import {partnershipIssue} from "./partnership";
import type { DealAssumptionsRecord as Assumptions } from "@workspace/db";

export function planError(a: Assumptions) {
  if (a.vacancyPct + a.concessionsPct > 100) return "Vacancy and concessions cannot total more than 100%.";
  const issue=partnershipIssue(a);
  if(issue)return issue;
  const plan = a.operatingPlan;
  if (!plan?.enabled) return;
  if (!Number.isInteger(a.holdYears) || a.holdYears < 3 || a.holdYears > 10)
    return "Use a whole 3–10 year hold.";
  if (
    !Number.isInteger(a.ioMonths) ||
    a.ioMonths < 0 ||
    a.amortYears <= 0 ||
    a.ratePct < 0
  )
    return "Check interest-only months, amortization and rate.";
  if (
    a.vacancyPct < 0 ||
    a.concessionsPct < 0 ||
    a.vacancyPct + a.concessionsPct > 100 ||
    a.rentGrowthPct <= -100 ||
    a.opexGrowthPct <= -100 ||
    a.capexReservePerUnit < 0
  )
    return "Check vacancy, concessions, reserves and growth.";
  if (plan.rentRoll.reduce((sum, r) => sum + r.count, 0) !== a.units)
    return "Rent roll must match property unit count.";
  if (
    plan.rentRoll.some(
      (r) =>
        !r.label.trim() ||
        r.market <= 0 ||
        r.start + Math.ceil(r.count / r.pace) - 1 + r.downtime >
          a.holdYears * 12,
    )
  )
    return "Label each unit group, provide market rent and finish all turns within the hold.";
  if (plan.expenses.some((e) => !e.label.trim())) return "Name each expense.";
  return undefined;
}
export function renoBudget(a: Assumptions) {
  return a.operatingPlan?.enabled
    ? a.operatingPlan.rentRoll.reduce((s, r) => s + r.budget * r.count, 0)
    : 0;
}
export function effectiveRents(a: Assumptions) {
  const plan = a.operatingPlan;
  if (!plan?.enabled) return a;
  const average = (key: "rent" | "market") =>
    plan.rentRoll.reduce((s, r) => s + r.count * r[key], 0) / a.units;
  return { ...a, currentRent: average("rent"), marketRent: average("market") };
}

export function annualExpense(
  e: { annualCost: number; growthPct: number; reset?: number },
  yearIndex: number,
) {
  if (yearIndex > 0 && e.reset !== undefined)
    return e.reset * (1 + e.growthPct / 100) ** (yearIndex - 1);
  return e.annualCost * (1 + e.growthPct / 100) ** yearIndex;
}

// Rows can represent a single unit or a batch. All counts are cumulative through
// month m. A turn with one month offline returns at the start of m + 1.
export function operatingMonths(
  a: Assumptions,
  growth: number,
  costFactor: number,
) {
  const plan = a.operatingPlan!;
  const count = (month: number, start: number, pace: number, n: number) =>
    Math.max(0, Math.min(n, (month - start + 1) * pace));
  const schedule = Array.from({ length: 12 * (a.holdYears + 1) }, (_, i) => {
    const month = i + 1,
      year = Math.floor(i / 12);
    let offline = 0,
      vacant = 0,
      completed = 0,
      renovation = 0,
      pgi = 0;
    const factor = (1 + growth / 100) ** year;
    for (const r of plan.rentRoll) {
      const started = count(month,r.start,r.pace,r.count),
        ready = count(month-r.downtime,r.start,r.pace,r.count);
      completed += ready;
      if (r.rent === 0) vacant += r.count - started;
      offline += started - ready;
      renovation += (started - count(month-1,r.start,r.pace,r.count)) * r.budget * costFactor;
      pgi +=
        (r.count - started) * r.rent +
        ready * r.market * factor;
    }
    const vacancyAndConcessions =
      (pgi * (a.vacancyPct + a.concessionsPct)) / 100;
    const ancillaryIncome =
      ((pgi - vacancyAndConcessions) * a.ancillaryPct) / 100;
    const egi = pgi - vacancyAndConcessions + ancillaryIncome;
    const opex = plan.expenses.reduce(
      (sum, e) => sum + annualExpense(e, year) / 12,
      0,
    );
    const capexReserves =
      ((a.units * a.capexReservePerUnit) / 12) *
      (1 + a.opexGrowthPct / 100) ** year;
    return {
      month,
      offline,
      vacant,
      vacancy: (pgi * a.vacancyPct) / 100,
      concessions: (pgi * a.concessionsPct) / 100,
      completed,
      renovation,
      pgi,
      vacancyAndConcessions,
      ancillaryIncome,
      egi,
      opex,
      capexReserves,
      noi: egi - opex - capexReserves,
    };
  });
  const years = Array.from({ length: a.holdYears + 1 }, (_, i) => {
    const rows = schedule.slice(i * 12, i * 12 + 12);
    const sum = (k: keyof (typeof rows)[number]) =>
      rows.reduce((n, row) => n + row[k], 0);
    return {
      pgi: sum("pgi"),
      vacancyAndConcessions: sum("vacancyAndConcessions"),
      ancillaryIncome: sum("ancillaryIncome"),
      egi: sum("egi"),
      opex: sum("opex"),
      capexReserves: sum("capexReserves"),
      noi: sum("noi"),
    };
  });
  return {
    rows: schedule.slice(0, -12),
    years,
    forward: years[a.holdYears].noi,
    stabilizedNoi:
      plan.rentRoll.reduce((n, r) => n + r.market * r.count * 12, 0) *
        (1 - (a.vacancyPct + a.concessionsPct) / 100) *
        (1 + a.ancillaryPct / 100) -
      years[0].opex -
      years[0].capexReserves,
  };
}

export function financeMonths(
  rows: ReturnType<typeof operatingMonths>["rows"],
  a: Assumptions,
  loan: number,
  payment: number,
  exit: number,
) {
  let balance = loan;
  return rows.map((r) => {
    const interest = (balance * a.ratePct) / 1200;
    const principal =
      r.month <= a.ioMonths
        ? 0
        : Math.min(balance, Math.max(0, payment - interest));
    balance = Math.max(0, balance - principal);
    const debtService = interest + principal;
    const sale = r.month === rows.length;
    const exitProceedsNet = sale ? exit * (1 - a.dispositionCostPct / 100) : 0;
    const loanPayoff = sale ? balance : 0;
    const totalUnleveredCf = r.noi + exitProceedsNet;
    return {
      ...r,
      interest,
      principal,
      debtService,
      balance: balance - loanPayoff,
      exitProceedsNet,
      loanPayoff,
      totalUnleveredCf,
      totalLeveredCf: totalUnleveredCf - debtService - loanPayoff,
      lp: 0,
      gp: 0,
    };
  });
}

// Solve directly in annual effective rates, not on rounded monthly IRRs.
export function monthlyIrr(flows: number[]) {
  let low = -0.999999,
    high = 1;
  const pv = (r: number) =>
    flows.reduce((s, v, i) => s + v / (1 + r) ** (i / 12), 0);
  if (!flows.some((x) => x > 0) || pv(low) < 0) return -100;
  while (pv(high) > 0 && high < 1e12) high *= 2;
  for (let i = 0; i < 70; i++) {
    const mid = (low + high) / 2;
    if (pv(mid) > 0) low = mid;
    else high = mid;
  }
  return Math.round(low * 10000) / 100;
}
