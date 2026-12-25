import type { DealRow, BuyBoxRow } from "@workspace/db";
import type { RiskScenario, RiskDeal, RiskReport } from "@workspace/api-zod";
import { setImmediate as pause } from "node:timers/promises";
import {
  monthlyPayment,
  calculateIrrPct,
  projectDcf,
} from "../underwritingEngine";
import { effectiveRents, monthlyIrr, operatingMonths } from "../monthly";
import { reverseUnderwrite } from "../reverseUnderwriting";
import { cityFor } from "../marketSources";
import { Distribution, TRIALS, factors } from "./distribution";

type Pair = { deal: DealRow; box: BuyBoxRow };
const discount = (r: number, frequency: number) =>
  Math.pow(1 + r / 100, -1 / frequency);
const clip = (x: number, min: number, max: number) =>
  Math.min(max, Math.max(min, x));
// Operating outcomes do not depend on purchase price. Store debt costs per dollar
// so every bid uses identical trials but a freshly constrained acquisition loan.
type Draw = {
  net: number;
  pv: number;
  debt: number;
  pvDebt: number;
  maxLoan: number;
};
export function solve(
  draws: Draw[],
  project: (price: number) => { seniorLoan: number; totalEquity: number },
  ceiling: number,
  confidence: number,
) {
  function probability(price: number) {
    const { seniorLoan: l, totalEquity: e } = project(price);
    let count = 0;
    for (const x of draws)
      if (l <= x.maxLoan && x.net - l * x.debt >= e && x.pv - l * x.pvDebt >= e)
        count++;
    return (100 * count) / draws.length;
  }
  let low = 0,
    high = ceiling + 1;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (probability(mid) >= confidence) low = mid;
    else high = mid;
  }
  return {
    offer: low,
    atOffer: low ? probability(low) : 0,
    nextDollar: low < ceiling ? probability(low + 1) : -1,
  };
}
async function simulateDeal(
  { deal: d, box }: Pair,
  input: RiskScenario,
  pool: Float64Array[],
  breached: Uint8Array,
): Promise<RiskDeal> {
  const a = effectiveRents({
    ...d.assumptions,
    ltcPct: Math.min(box.maxLtcPct, d.assumptions.ltcPct),
  });
  const ops = a.operatingPlan?.enabled
    ? operatingMonths(a, a.rentGrowthPct, 1)
    : undefined;
  const project = (askingPrice: number) =>
    projectDcf({ ...a, askingPrice }, d.strategy, undefined, ops);
  const base = project(a.askingPrice),
    { ceiling } = reverseUnderwrite(
      a,
      box,
      project,
      ops ? monthlyIrr : calculateIrrPct,
    );
  const hurdle = Math.max(input.target, box.minLeveredIrrPct, a.bidIrrPct ?? 0);
  const frequency = ops ? 12 : 1,
    n = frequency * base.holdYears;
  const df = discount(input.target, frequency),
    bidDf = discount(hurdle, frequency);
  const source = ops ? ops.rows : base.cashFlows;
  const forward = ops?.years[base.holdYears];
  const rows = [...source, forward ?? source[n - 1]].map((r, i) => {
    const multiplier = i === n && !forward ? 1 + a.rentGrowthPct / 100 : 1;
    // Use unrounded NOI for annual flows and reconcile other components to it.
    const annual = ops ? undefined : base.annual[Math.min(n - 1, i)];
    const egi = annual?.egi ?? r.egi,
      noi = annual?.noi ?? r.noi;
    const concessions = a.concessionsPct * (ops || i === 0 ? 1 : 0.5);
    const occupied = 1 - (a.vacancyPct + concessions) / 100;
    const potential =
      occupied > 0 ? egi / occupied : r.pgi * (1 + a.ancillaryPct / 100);
    return {
      noi: noi * multiplier,
      egi: egi * multiplier,
      potential: potential * multiplier,
      expense: r.opex * multiplier,
      concessions,
    };
  });
  const sample = factors(
    input.seed,
    cityFor(d.market) ?? d.market.trim().toLowerCase(),
    d.id,
  );
  const dist = new Distribution(),
    draws: Draw[] = [];
  const cf = new Float64Array(n + 1);
  const loan = base.seniorLoan;
  for (let trial = 0; trial < TRIALS; trial++) {
    if (trial % 500 === 0) await pause();
    const z = sample(),
      rent = Math.max(0, 1 + (z.rent * input.rent) / 100),
      vacancy = clip(a.vacancyPct + z.vacancy * input.vacancy, 0, 100),
      expenses = Math.max(-1, (z.expenses * input.expenses) / 100);
    const rate = Math.max(0, a.ratePct + (input.rate * z.rate) / 100),
      payment = monthlyPayment(1, rate, a.amortYears);
    const cap = Math.max(3, base.exitCapPct + (input.exit * z.exit) / 100);
    const noi = (i: number) => {
      const r = rows[i];
      return (
        r.noi -
        r.egi +
        r.potential * rent * Math.max(0, 1 - (vacancy + r.concessions) / 100) -
        r.expense * expenses
      );
    };
    let debt = 0,
      pvDebt = 0,
      net = 0,
      pv = 0,
      maxLoan = Infinity,
      balance = 1,
      annualNoi = 0,
      annualService = 0,
      f = 1;
    cf[0] = -base.totalEquity;
    pool[trial][0] += cf[0];
    for (let i = 0; i < n; i++) {
      const operating = noi(i);
      annualNoi += operating;
      let service = 0;
      const step = 12 / frequency;
      for (let m = i * step + 1; m <= (i + 1) * step; m++) {
        const interest = (balance * rate) / 1200;
        const principal =
          m <= a.ioMonths
            ? 0
            : Math.min(balance, Math.max(0, payment - interest));
        balance -= principal;
        service += interest + principal;
      }
      annualService += service;
      if ((i + 1) % frequency === 0) {
        if (annualService > 0)
          maxLoan = Math.min(maxLoan, Math.max(0, annualNoi) / annualService);
        annualNoi = 0;
        annualService = 0;
      }
      const exit = i === n - 1;
      const proceeds =
        operating +
        (exit
          ? ((Math.max(0, noi(n)) * 100) / cap) *
            (1 - a.dispositionCostPct / 100)
          : 0);
      const cost = service + (exit ? balance : 0);
      f *= bidDf;
      debt += cost;
      pvDebt += cost * f;
      net += proceeds;
      pv += proceeds * f;
      cf[i + 1] = proceeds - loan * cost;
      pool[trial][(i + 1) * step] += cf[i + 1];
    }
    draws.push({ net, pv, debt, pvDebt, maxLoan });
    if (loan > maxLoan) breached[trial] = 1;
    dist.add(cf, frequency, df, loan > maxLoan);
  }
  return {
    id: d.id,
    name: d.dealName,
    market: d.market,
    box: box.name,
    ask: a.askingPrice,
    hold: base.holdYears,
    ceiling,
    hurdle,
    ...solve(draws, project, ceiling, input.confidence),
    outcomes: dist.result(base.totalEquity),
  };
}
export async function simulate(
  pairs: Pair[],
  input: RiskScenario,
): Promise<RiskReport> {
  const pool = Array.from({ length: TRIALS }, () => new Float64Array(121));
  const breached = new Uint8Array(TRIALS);
  const deals: RiskDeal[] = [];
  for (const pair of [...pairs].sort((a, b) =>
    a.deal.id.localeCompare(b.deal.id),
  ))
    deals.push(await simulateDeal(pair, input, pool, breached));
  const dist = new Distribution();
  const df = discount(input.target, 12);
  for (let i = 0; i < TRIALS; i++) {
    if (i % 500 === 0) await pause();
    dist.add(pool[i], 12, df, !!breached[i]);
  }
  return {
    generated: new Date().toISOString(),
    trials: TRIALS,
    deals,
    portfolio:
      deals.length === 1 ? deals[0].outcomes : dist.result(-pool[0][0]),
  };
}
