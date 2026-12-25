import type { DealRow, BuyBoxRow, DealAssumptionsRecord } from "@workspace/db";
import type {
  PortfolioScenario,
  StrategyCandidate,
  StrategyProjection,
} from "@workspace/api-zod";
import { projectDcf, calculateIrrPct } from "./underwritingEngine";
import { effectiveRents, monthlyIrr, operatingMonths } from "./monthly";
import { reverseUnderwrite } from "./reverseUnderwriting";

export function scenarioProjection(
  a: DealAssumptionsRecord,
  strategy: string,
  hurdle: number,
  s?: PortfolioScenario,
): StrategyProjection {
  const factor = 1 - (s?.rent ?? 0) / 100;
  const plan = a.operatingPlan;
  const model = effectiveRents({
    ...a,
    ratePct: a.ratePct + (s?.rate ?? 0) / 100,
    exitCapPct: a.exitCapPct + (s?.exit ?? 0) / 100,
    currentRent: a.currentRent * factor,
    marketRent: a.marketRent * factor,
    operatingPlan: plan?.enabled
      ? {
          ...plan,
          rentRoll: plan.rentRoll.map((r) => ({
            ...r,
            rent: r.rent * factor,
            market: r.market * factor,
            downtime: r.downtime + (s?.delay ?? 0),
          })),
        }
      : plan,
  });
  const p = projectDcf(model, strategy);
  const flows = [...p.leveredSeries];
  // Annual proxy: the acquisition loan is already funded when lost rent occurs.
  if (!plan?.enabled && s?.delay) {
    const loss = (Math.max(0, p.annual[0].egi) * s.delay) / 12;
    p.annual[0].noi -= loss;
    flows[1] -= loss;
  }
  const periods = plan?.enabled ? 12 : 1;
  const reserve = flows.slice(1).reduce((n, v) => n + Math.max(0, -v), 0);
  const npv = flows.reduce(
    (n, v, i) => n + v / (1 + hurdle / 100) ** (i / periods),
    0,
  );
  const ratios = p.annual
    .filter((y) => y.debtService > 0)
    .map((y) => y.noi / y.debtService);
  return {
    equity: Math.ceil(p.totalEquity),
    reserve: Math.ceil(reserve),
    debt: p.seniorLoan,
    basis: Math.round(p.totalDevelopmentCost),
    npv: Math.floor(npv),
    dscr: ratios.length ? Math.min(...ratios) : 0,
    irr: plan?.enabled ? monthlyIrr(flows) : calculateIrrPct(flows),
    multiple:
      flows.reduce((n, v) => n + Math.max(0, v), 0) / (p.totalEquity + reserve),
  };
}
export function candidate(
  d: DealRow,
  box: BuyBoxRow,
  s: PortfolioScenario,
  flags: number,
): StrategyCandidate {
  const a = effectiveRents({
    ...d.assumptions,
    ltcPct: Math.min(d.assumptions.ltcPct, box.maxLtcPct),
  });
  const hold = d.stage === "closed";
  const price = hold
    ? a.askingPrice
    : Math.floor((a.askingPrice * (100 - s.discount)) / 100);
  const model = { ...a, askingPrice: price };
  const hurdle = Math.max(a.bidIrrPct ?? 0, box.minLeveredIrrPct);
  const ops = a.operatingPlan?.enabled
    ? operatingMonths(a, a.rentGrowthPct, 1)
    : undefined;
  const { ceiling, bidAnalysis } = reverseUnderwrite(
    a,
    box,
    (askingPrice) =>
      projectDcf({ ...a, askingPrice }, d.strategy, undefined, ops),
    ops ? monthlyIrr : calculateIrrPct,
  );
  const base = scenarioProjection(model, d.strategy, hurdle);
  return {
    id: d.id,
    name: d.dealName,
    market: d.market,
    asset: d.assetType,
    stage: d.stage,
    box: box.name,
    flags,
    price,
    ask: a.askingPrice,
    ceiling,
    binding: bidAnalysis.binding,
    monthly: !!ops,
    marketLimit: box.maxMarketConcentrationCount,
    assetLimit: box.maxAssetTypeConcentrationCount,
    hurdle,
    coverage: Math.max(a.minDscr, a.bidDscr ?? 0, box.minDscr),
    base,
    stress: hold ? base : scenarioProjection(model, d.strategy, hurdle, s),
  };
}
