import { financialChecks } from "./financialChecks";
import { allocate } from "./partnership";
import { effectiveRents, financeMonths, monthlyIrr, operatingMonths, renoBudget } from "./monthly";
import { reverseUnderwrite } from "./reverseUnderwriting";
import type {
  BuyBoxRow,
  DealAssumptionsRecord,
  DealDocumentRow,
  DealRow,
} from "@workspace/db";

import {agencyRate as BENCHMARK_AGENCY_RATE_PCT} from "./ratePolicy";

const clamp = (v: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, v));

const round2 = (v: number): number =>
  Number.isFinite(v) ? Math.round(v * 100) / 100 : 0;

/**
 * Newton-Raphson + bisection fallback IRR solver for annual cash flows [CF0, CF1, ..., CFn].
 * Returns IRR as percentage (e.g. 16.45 for 16.45%).
 */
export function calculateIrrPct(cashFlows: number[]): number {
  if (cashFlows.length < 2) return 0;
  const hasNeg = cashFlows.some((c) => c < 0);
  const hasPos = cashFlows.some((c) => c > 0);
  if (!hasNeg || !hasPos) return hasPos ? 100 : -99;

  const npv = (r: number) =>
    cashFlows.reduce((acc, cf, t) => acc + cf / Math.pow(1 + r, t), 0);

  let rate = 0.14;
  for (let i = 0; i < 60; i++) {
    let f = 0;
    let df = 0;
    for (let t = 0; t < cashFlows.length; t++) {
      const denom = Math.pow(1 + rate, t);
      f += cashFlows[t] / denom;
      if (t > 0) df -= (t * cashFlows[t]) / (denom * (1 + rate));
    }
    if (Math.abs(f) < 1e-6) return round2(clamp(rate * 100, -95, 200));
    if (Math.abs(df) < 1e-10) break;
    const next = rate - f / df;
    if (!Number.isFinite(next) || next <= -0.98 || next > 5) break;
    rate = next;
  }

  // Bisection fallback
  let lo = -0.95;
  let hi = 3.0;
  let fLo = npv(lo);
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    const fMid = npv(mid);
    if (Math.abs(fMid) < 1e-5) return round2(clamp(mid * 100, -95, 200));
    if ((fLo > 0 && fMid > 0) || (fLo < 0 && fMid < 0)) {
      lo = mid;
      fLo = fMid;
    } else {
      hi = mid;
    }
  }
  return round2(clamp(((lo + hi) / 2) * 100, -95, 200));
}

export function monthlyPayment(
  loan: number,
  ratePct: number,
  amortYears: number,
): number {
  if (loan <= 0 || amortYears <= 0) return 0;
  const r = ratePct / 1200;
  const n = amortYears * 12;
  if (r === 0) return loan / n;
  return (loan * r) / (1 - Math.pow(1 + r, -n));
}

function remainingLoanBalance(
  loan: number,
  ratePct: number,
  amortYears: number,
  amortMonthsPaid: number,
): number {
  if (loan <= 0) return 0;
  if (amortMonthsPaid <= 0) return loan;
  const r = ratePct / 1200;
  const n = amortYears * 12;
  if (r === 0) return Math.max(0, loan * (1 - amortMonthsPaid / n));
  const factor = Math.pow(1 + r, n);
  const paidFactor = Math.pow(1 + r, Math.min(amortMonthsPaid, n));
  return Math.max(0, (loan * (factor - paidFactor)) / (factor - 1));
}

/**
 * Allocates each year's levered cash flow between LP and GP. Each hurdle keeps a
 * running balance: LP contributions compounded at the hurdle rate, less LP
 * distributions. A tier stays open until its balance is repaid, which is the
 * point at which the LP has earned exactly that IRR. Shortfall years are funded
 * pro rata and raise every balance.
 */
export function runWaterfall(
  cashFlows: number[],
  proRataLp: number,
  hurdles: Array<{ hurdlePct: number; lpSplit: number }>,
  residualLpSplit: number,
  periodsPerYear = 1,
) {
  const balances = hurdles.map(() => 0);
  const tiers = [...hurdles, null].map(() => ({ lp: 0, gp: 0 }));
  const lpSeries: number[] = [];
  const gpSeries: number[] = [];

  cashFlows.forEach((cf, year) => {
    if (year > 0) {
      hurdles.forEach((h, i) => (balances[i] *= (1 + h.hurdlePct / 100) ** (1 / periodsPerYear)));
    }
    if (cf < 0) {
      balances.forEach((_, i) => (balances[i] += -cf * proRataLp));
      lpSeries.push(cf * proRataLp);
      gpSeries.push(cf * (1 - proRataLp));
      return;
    }

    let remaining = cf;
    let lpPaid = 0;
    let gpPaid = 0;
    const pay = (tier: number, dollars: number, lpShare: number) => {
      const lp = dollars * lpShare;
      tiers[tier].lp += lp;
      tiers[tier].gp += dollars - lp;
      lpPaid += lp;
      gpPaid += dollars - lp;
      remaining -= dollars;
      balances.forEach((_, i) => (balances[i] -= lp));
    };
    hurdles.forEach((h, i) => {
      const needed = Math.max(0, balances[i]) / h.lpSplit;
      pay(i, Math.min(remaining, needed), h.lpSplit);
    });
    pay(hurdles.length, remaining, residualLpSplit);
    lpSeries.push(lpPaid);
    gpSeries.push(gpPaid);
  });

  return { tiers, lpSeries, gpSeries };
}

export interface CoreDcfOutput {
  monthlyFlows?: ReturnType<typeof financeMonths>;
  totalDevelopmentCost: number;
  closingCosts: number;
  hardCosts: number;
  softCosts: number;
  contingency: number;
  seniorLoan: number;
  totalEquity: number;
  year1Noi: number;
  stabilizedNoi: number;
  goingInCapPct: number;
  stabilizedYocPct: number;
  devSpreadBps: number;
  residualLandValue: number;
  exitValuation: number;
  unleveredIrrPct: number;
  leveredIrrPct: number;
  equityMultiple: number;
  avgCocPct: number;
  year1CocPct: number;
  year1Dscr: number;
  stabilizedDscr: number;
  year1DebtYieldPct: number;
  breakEvenOccPct: number;
  rentGapPct: number;
  debtSizing: {
    requestedLoan: number;
    ltcConstrainedLoan: number;
    ltvConstrainedLoan: number;
    dscrConstrainedLoan: number;
    debtYieldConstrainedLoan: number;
    bindingLoanAmount: number;
    bindingConstraint: string;
    actualLtcPct: number;
    actualLtvPct: number;
    year1Dscr: number;
    stabilizedDscr: number;
    year1DebtYieldPct: number;
    stabilizedDebtYieldPct: number;
    ioAnnualDebtService: number;
    amortAnnualDebtService: number;
  };
  cashFlows: Array<{
    year: number;
    pgi: number;
    vacancyAndConcessions: number;
    ancillaryIncome: number;
    egi: number;
    opex: number;
    capexReserves: number;
    noi: number;
    debtService: number;
    cashFlowBeforeTax: number;
    exitProceedsNet: number;
    loanPayoff: number;
    totalUnleveredCf: number;
    totalLeveredCf: number;
    dscr: number;
    debtYieldPct: number;
  }>;
  waterfall: {
    partnership?: ReturnType<typeof allocate>["partnership"];
    totalEquity: number;
    lpEquity: number;
    gpEquity: number;
    totalDistributions: number;
    lpDistributions: number;
    gpDistributions: number;
    gpPromoteDollars: number;
    lpIrrPct: number;
    gpIrrPct: number;
    lpEquityMultiple: number;
    gpEquityMultiple: number;
    partnerCashFlows: Array<{ year: number; lp: number; gp: number }>;
    tiers: Array<{
      name: string;
      lpSharePct: number;
      gpSharePct: number;
      lpDollars: number;
      gpDollars: number;
      totalDollars: number;
    }>;
  };
}

export function projectDcf(
  a: DealAssumptionsRecord,
  strategy: string,
  overrides?: {
    rentGrowthDeltaPct?: number;
    exitCapDeltaPct?: number;
    hardCostDeltaPct?: number;
  },
  cached?: ReturnType<typeof operatingMonths>,
) {
  const holdYears = clamp(Math.round(a.holdYears || 5), 3, 10);
  const units = Math.max(1, Math.round(a.units || 1));
  const closingCosts = (a.askingPrice * a.closingCostPct) / 100;
  const costFactor = 1 + (overrides?.hardCostDeltaPct ?? 0) / 100;
  const hardCosts = (a.hardCosts + renoBudget(a)) * costFactor;
  const softCosts = (hardCosts * a.softCostsPct) / 100;
  const contingency = ((hardCosts + softCosts) * a.contingencyPct) / 100;
  const totalDevelopmentCost =
    a.askingPrice + closingCosts + hardCosts + softCosts + contingency;

  const rentGrowthPct = a.rentGrowthPct + (overrides?.rentGrowthDeltaPct ?? 0);
  const exitCapPct = Math.max(
    3.0,
    a.exitCapPct + (overrides?.exitCapDeltaPct ?? 0),
  );

  const detailed = cached ?? (a.operatingPlan?.enabled ? operatingMonths(a,rentGrowthPct,costFactor) : undefined);
  const first = detailed?.years[0];
  // Stabilized Year 2/3 NOI proxy for sizing and YoC
  const stabilizedPgi = units * a.marketRent * 12;
  const stabilizedVac =
    (stabilizedPgi * (a.vacancyPct + a.concessionsPct)) / 100;
  const stabilizedAnc =
    ((stabilizedPgi - stabilizedVac) * a.ancillaryPct) / 100;
  const stabilizedEgi = stabilizedPgi - stabilizedVac + stabilizedAnc;
  const stabilizedOpex = (stabilizedEgi * a.opexRatioPct) / 100;
  const stabilizedCapex = units * a.capexReservePerUnit;
  const stabilizedNoi = detailed?.stabilizedNoi ?? stabilizedEgi - stabilizedOpex - stabilizedCapex;

  // Year 1 NOI
  const y1Rent =
    strategy === "ground_up_dev" ? a.marketRent * 0.72 : a.currentRent;
  const y1Pgi = first?.pgi ?? units * y1Rent * 12;
  const y1Vac = (y1Pgi * (a.vacancyPct + a.concessionsPct)) / 100;
  const y1Anc = ((y1Pgi - y1Vac) * a.ancillaryPct) / 100;
  const y1Egi = y1Pgi - y1Vac + y1Anc;
  const y1Opex = first?.opex ?? (y1Egi * a.opexRatioPct) / 100;
  const y1Capex = units * a.capexReservePerUnit;
  const year1Noi = first?.noi ?? y1Egi - y1Opex - y1Capex;

  // Constraining Debt Sizing (min of LTC, LTV, DSCR, Debt Yield)
  // Construction debt uses stabilized operations. For existing acquisitions,
  // projected rent upside cannot resurrect a nonpositive first-year income cap.
  const sizingNoi = strategy === "ground_up_dev" ? Math.max(0, stabilizedNoi)
    : year1Noi <= 0 ? 0
    : strategy === "opportunistic" ? Math.max(0, stabilizedNoi)
    : Math.max(year1Noi, stabilizedNoi * 0.92);
  const ltcConstrainedLoan = (totalDevelopmentCost * a.ltcPct) / 100;
  const impliedStabValue =
    exitCapPct > 0 ? stabilizedNoi / (exitCapPct / 100) : a.landOrArvValue;
  const valuationBasis = Math.max(a.askingPrice, impliedStabValue);
  const ltvConstrainedLoan = (valuationBasis * a.maxLtvPct) / 100;

  const annualConstant =
    monthlyPayment(1, a.ratePct, a.amortYears) * 12;
  const dscrConstrainedLoan =
    annualConstant > 0 && a.minDscr > 0
      ? sizingNoi / (a.minDscr * annualConstant)
      : ltcConstrainedLoan;
  const debtYieldConstrainedLoan =
    a.minDebtYieldPct > 0
      ? sizingNoi / (a.minDebtYieldPct / 100)
      : ltcConstrainedLoan;

  const candidates = [
    { name: "LTC Constraint", amount: ltcConstrainedLoan },
    { name: "LTV Constraint", amount: ltvConstrainedLoan },
    { name: "DSCR Constraint", amount: dscrConstrainedLoan },
    { name: "Debt Yield Constraint", amount: debtYieldConstrainedLoan },
  ].filter((c) => Number.isFinite(c.amount));

  candidates.sort((x, y) => x.amount - y.amount);
  const binding = candidates[0] ?? {
    name: "LTC Constraint",
    amount: ltcConstrainedLoan,
  };
  const seniorLoan = a.ltcPct <= 0 || a.maxLtvPct <= 0 ? 0 : Math.max(0, Math.floor(binding.amount + 1e-8));
  const totalEquity = Math.max(1, totalDevelopmentCost - seniorLoan);

  const ioAnnualDebtService = (seniorLoan * a.ratePct) / 100;
  const amortAnnualDebtService =
    monthlyPayment(seniorLoan, a.ratePct, a.amortYears) * 12;

  // Multi-year cash flows
  const annual: {noi:number; debtService:number; egi:number; loanPayoff:number; totalUnleveredCf:number}[] = [];
  const cashFlows: CoreDcfOutput["cashFlows"] = [];
  const unleveredSeries: number[] = [-totalDevelopmentCost];
  const leveredSeries: number[] = [-totalEquity];

  let amortMonthsAccum = 0;
  let totalOperatingCf = 0;
  let exitValuation = 0;

  const monthlyFlows = detailed ? financeMonths(detailed.rows,a,seniorLoan,amortAnnualDebtService/12,detailed.forward/(exitCapPct/100)) : undefined;
  if (detailed && monthlyFlows) {
    exitValuation = detailed.forward/(exitCapPct/100);
    for (const row of monthlyFlows) {
      unleveredSeries.push(row.totalUnleveredCf);
      leveredSeries.push(row.totalLeveredCf);
    }
    for(let year=1;year<=holdYears;year++){
      const ops=detailed.years[year-1];
      const rows=monthlyFlows.slice(12*(year-1),12*year);
      const debtService=rows.reduce((s,r)=>s+r.debtService,0);
      const cashFlowBeforeTax=ops.noi-debtService;
      totalOperatingCf+=cashFlowBeforeTax;
      const {loanPayoff,exitProceedsNet}=rows[11];
      annual.push({noi:ops.noi,debtService,egi:ops.egi,loanPayoff,totalUnleveredCf:ops.noi+exitProceedsNet});
      cashFlows.push({year,...ops,debtService,cashFlowBeforeTax,exitProceedsNet,loanPayoff,
        totalUnleveredCf:ops.noi+exitProceedsNet,totalLeveredCf:cashFlowBeforeTax+exitProceedsNet-loanPayoff,
        dscr:round2(debtService>0?ops.noi/debtService:0),debtYieldPct:round2(seniorLoan>0?ops.noi*100/seniorLoan:0)});
    }
  } else for (let yr = 1; yr <= holdYears; yr++) {
    // Rent convergence from currentRent toward marketRent over Years 1-2, then market growth
    let effectiveMonthlyRent: number;
    if (strategy === "ground_up_dev") {
      const leaseUpFactor = yr === 1 ? 0.72 : yr === 2 ? 0.96 : 1.0;
      effectiveMonthlyRent =
        a.marketRent *
        leaseUpFactor *
        Math.pow(1 + rentGrowthPct / 100, Math.max(0, yr - 2));
    } else if (yr === 1) {
      effectiveMonthlyRent = a.currentRent;
    } else if (yr === 2) {
      effectiveMonthlyRent =
        (a.currentRent + a.marketRent) / 2 * (1 + rentGrowthPct / 100);
    } else {
      effectiveMonthlyRent =
        a.marketRent * Math.pow(1 + rentGrowthPct / 100, yr - 2);
    }

    const pgi = units * effectiveMonthlyRent * 12;
    const vacRate =
      yr === 1 ? a.vacancyPct + a.concessionsPct : a.vacancyPct + a.concessionsPct * 0.5;
    const vacancyAndConcessions = (pgi * vacRate) / 100;
    const ancillaryIncome =
      ((pgi - vacancyAndConcessions) * a.ancillaryPct) / 100;
    const egi = pgi - vacancyAndConcessions + ancillaryIncome;

    const opexBase = (egi * a.opexRatioPct) / 100;
    const opexGrowthFactor = Math.pow(
      1 + (a.opexGrowthPct - rentGrowthPct * 0.5) / 100,
      Math.max(0, yr - 1),
    );
    const opex = opexBase * clamp(opexGrowthFactor, 0.85, 1.25);
    const capexReserves =
      units * a.capexReservePerUnit * Math.pow(1 + a.opexGrowthPct / 100, yr - 1);
    const noi = egi - opex - capexReserves;

    // IO months calculation for this year
    const yrStartMonth = (yr - 1) * 12;
    const yrEndMonth = yr * 12;
    const ioMonthsInYr = clamp(a.ioMonths - yrStartMonth, 0, 12);
    const amortMonthsInYr = 12 - ioMonthsInYr;
    amortMonthsAccum += amortMonthsInYr;

    const debtService =
      (ioAnnualDebtService * ioMonthsInYr) / 12 +
      (amortAnnualDebtService * amortMonthsInYr) / 12;
    const cashFlowBeforeTax = noi - debtService;
    totalOperatingCf += cashFlowBeforeTax;

    let exitProceedsNet = 0;
    let loanPayoff = 0;

    if (yr === holdYears) {
      const forwardNoi = noi * (1 + rentGrowthPct / 100);
      exitValuation = forwardNoi / (exitCapPct / 100);
      exitProceedsNet = exitValuation * (1 - a.dispositionCostPct / 100);
      loanPayoff = remainingLoanBalance(
        seniorLoan,
        a.ratePct,
        a.amortYears,
        amortMonthsAccum,
      );
    }

    const totalUnleveredCf = noi + exitProceedsNet;
    const totalLeveredCf = cashFlowBeforeTax + (exitProceedsNet - loanPayoff);

    unleveredSeries.push(totalUnleveredCf);
    leveredSeries.push(totalLeveredCf);

    annual.push({noi,debtService,egi,loanPayoff,totalUnleveredCf});
    cashFlows.push({
      year: yr,
      pgi: Math.round(pgi),
      vacancyAndConcessions: Math.round(vacancyAndConcessions),
      ancillaryIncome: Math.round(ancillaryIncome),
      egi: Math.round(egi),
      opex: Math.round(opex),
      capexReserves: Math.round(capexReserves),
      noi: Math.round(noi),
      debtService: Math.round(debtService),
      cashFlowBeforeTax: Math.round(cashFlowBeforeTax),
      exitProceedsNet: Math.round(exitProceedsNet),
      loanPayoff: Math.round(loanPayoff),
      totalUnleveredCf: Math.round(totalUnleveredCf),
      totalLeveredCf: Math.round(totalLeveredCf),
      dscr: round2(debtService > 0 ? noi / debtService : 0),
      debtYieldPct: round2(seniorLoan > 0 ? (noi / seniorLoan) * 100 : 0),
    });
  }

  return { monthlyFlows, annual, holdYears, closingCosts, hardCosts, softCosts, contingency, totalDevelopmentCost,
    exitCapPct, stabilizedNoi, y1Pgi, y1Opex, y1Capex, year1Noi, ltcConstrainedLoan,
    valuationBasis, ltvConstrainedLoan, dscrConstrainedLoan, debtYieldConstrainedLoan,
    binding, seniorLoan, totalEquity, ioAnnualDebtService, amortAnnualDebtService,
    cashFlows, unleveredSeries, leveredSeries, totalOperatingCf, exitValuation };
}

export function equityRatio(flows:number[]){
 const contributed=flows.reduce((n,x)=>n-Math.min(x,0),0);
 return round2(flows.slice(1).reduce((n,x)=>n+Math.max(x,0),0)/contributed);
}
export function runCoreDcf(
  a: DealAssumptionsRecord,
  strategy: string,
  overrides?: {
    rentGrowthDeltaPct?: number;
    exitCapDeltaPct?: number;
    hardCostDeltaPct?: number;
  },
  schedule?: ReturnType<typeof operatingMonths>,
): CoreDcfOutput {
  const { monthlyFlows, annual, holdYears, closingCosts, hardCosts, softCosts, contingency, totalDevelopmentCost,
    exitCapPct, stabilizedNoi, y1Pgi, y1Opex, y1Capex, year1Noi, ltcConstrainedLoan,
    valuationBasis, ltvConstrainedLoan, dscrConstrainedLoan, debtYieldConstrainedLoan,
    binding, seniorLoan, totalEquity, ioAnnualDebtService, amortAnnualDebtService,
    cashFlows, unleveredSeries, leveredSeries, totalOperatingCf, exitValuation } = projectDcf(a,strategy,overrides,schedule);
  const irr = monthlyFlows ? monthlyIrr : calculateIrrPct;
  const unleveredIrrPct = irr(unleveredSeries);
  const leveredIrrPct = irr(leveredSeries);
  const totalDistributions = leveredSeries
    .slice(1)
    .reduce((acc, v) => acc + Math.max(0, v), 0);
  const equityMultiple = equityRatio(leveredSeries);
  const avgCocPct = round2((totalOperatingCf / holdYears / totalEquity) * 100);
  const year1CocPct = round2(
    ((cashFlows[0]?.cashFlowBeforeTax ?? 0) / totalEquity) * 100,
  );
  const goingInCapPct = round2((year1Noi / totalDevelopmentCost) * 100);
  const stabilizedYocPct = round2((stabilizedNoi / totalDevelopmentCost) * 100);
  const devSpreadBps = Math.round((stabilizedYocPct - exitCapPct) * 100);

  // Residual Land Value: what land price yields target development spread (+150 bps over exit cap)
  const targetDevYoc = (exitCapPct + 1.5) / 100;
  const maxSupportableTotalCost =
    targetDevYoc > 0 ? stabilizedNoi / targetDevYoc : totalDevelopmentCost;
  const nonLandCosts = closingCosts + hardCosts + softCosts + contingency;
  const residualLandValue = Math.round(
    Math.max(0, maxSupportableTotalCost - nonLandCosts),
  );

  const year1Dscr = round2(cashFlows[0]?.dscr ?? 0);
  const stabilizedDscr = round2(
    amortAnnualDebtService > 0 ? stabilizedNoi / amortAnnualDebtService : 0,
  );
  const year1DebtYieldPct = round2(
    seniorLoan > 0 ? (year1Noi / seniorLoan) * 100 : 0,
  );
  const stabilizedDebtYieldPct = round2(
    seniorLoan > 0 ? (stabilizedNoi / seniorLoan) * 100 : 0,
  );
  const breakEvenOccPct = round2(
    clamp(
      y1Pgi > 0
        ? ((y1Opex + y1Capex + (cashFlows[0]?.debtService ?? 0)) /
            (y1Pgi * (1 + a.ancillaryPct / 100))) *
            100
        : 100,
      0,
      100,
    ),
  );
  const rentGapPct = round2(
    a.currentRent > 0 ? ((a.marketRent - a.currentRent) / a.currentRent) * 100 : 0,
  );

  // LP / GP Promote Waterfall, run year by year against LP IRR hurdles.
  const lpSplit = clamp(a.lpEquitySplitPct, 50, 99) / 100;
  const gpSplit = 1 - lpSplit;
  const h1LpSplit = clamp(a.hurdle1LpSplitPct, 40, 95) / 100;
  const h2LpSplit = clamp(a.hurdle2LpSplitPct, 30, 90) / 100;
  const resLpSplit = Math.max(0.5, h2LpSplit - 0.1);
  const waterfallRun = runWaterfall(leveredSeries, lpSplit, [
    { hurdlePct: a.prefReturnPct, lpSplit },
    { hurdlePct: a.hurdle1IrrPct, lpSplit: h1LpSplit },
    { hurdlePct: a.hurdle2IrrPct, lpSplit: h2LpSplit },
  ], resLpSplit, monthlyFlows ? 12 : 1);
  const [t1, t2, t3, t4] = waterfallRun.tiers;
  const sum = (xs: number[]) => xs.reduce((acc, v) => acc + v, 0);
  const contributed = (xs: number[]) => -sum(xs.filter((v) => v < 0));
  const received = (xs: number[]) => sum(xs.filter((v) => v > 0));
  const lpEquity = Math.round(contributed(waterfallRun.lpSeries));
  const gpEquity = Math.round(contributed(waterfallRun.gpSeries));
  const lpDistributions = Math.round(received(waterfallRun.lpSeries));
  const gpDistributions = Math.round(totalDistributions) - lpDistributions;
  const gpPromoteDollars = Math.max(
    0,
    Math.round(gpDistributions - totalDistributions * gpSplit),
  );

  monthlyFlows?.forEach((row,i)=>{ row.lp=waterfallRun.lpSeries[i+1]; row.gp=waterfallRun.gpSeries[i+1]; });
  const annualPartner = (series:number[],year:number)=> monthlyFlows && year ? sum(series.slice(1+(year-1)*12,1+year*12)) : series[year];
  const standardWaterfall = {
    // Includes any later-year shortfall funded pro rata by both partners.
    totalEquity: lpEquity + gpEquity,
    lpEquity,
    gpEquity,
    totalDistributions: Math.round(totalDistributions),
    lpDistributions,
    gpDistributions,
    gpPromoteDollars,
    lpIrrPct: irr(waterfallRun.lpSeries),
    gpIrrPct: irr(waterfallRun.gpSeries),
    lpEquityMultiple: round2(lpEquity > 0 ? lpDistributions / lpEquity : 0),
    gpEquityMultiple: round2(gpEquity > 0 ? gpDistributions / gpEquity : 0),
    partnerCashFlows: Array.from({length:holdYears+1},(_,year) => ({
      year,
      lp: Math.round(annualPartner(waterfallRun.lpSeries,year)),
      gp: Math.round(annualPartner(waterfallRun.gpSeries,year)),
    })),
    tiers: [
      {
        name: `Return of Capital + ${a.prefReturnPct}% Pref`,
        lpSharePct: round2(lpSplit * 100),
        gpSharePct: round2(gpSplit * 100),
        lpDollars: Math.round(t1.lp),
        gpDollars: Math.round(t1.gp),
        totalDollars: Math.round(t1.lp + t1.gp),
      },
      {
        name: `Tier 1 (${a.prefReturnPct}%–${a.hurdle1IrrPct}% IRR)`,
        lpSharePct: round2(h1LpSplit * 100),
        gpSharePct: round2((1 - h1LpSplit) * 100),
        lpDollars: Math.round(t2.lp),
        gpDollars: Math.round(t2.gp),
        totalDollars: Math.round(t2.lp + t2.gp),
      },
      {
        name: `Tier 2 (${a.hurdle1IrrPct}%–${a.hurdle2IrrPct}% IRR)`,
        lpSharePct: round2(h2LpSplit * 100),
        gpSharePct: round2((1 - h2LpSplit) * 100),
        lpDollars: Math.round(t3.lp),
        gpDollars: Math.round(t3.gp),
        totalDollars: Math.round(t3.lp + t3.gp),
      },
      {
        name: `Residual Above ${a.hurdle2IrrPct}% IRR`,
        lpSharePct: round2(resLpSplit * 100),
        gpSharePct: round2((1 - resLpSplit) * 100),
        lpDollars: Math.round(t4.lp),
        gpDollars: Math.round(t4.gp),
        totalDollars: Math.round(t4.lp + t4.gp),
      },
    ],
  };

  const when=a.partnership?.refiYear ?? 0;
  const waterfall:CoreDcfOutput["waterfall"] = a.partnership ? allocate(a,monthlyFlows ?? annual,totalEquity,
    when ? monthlyFlows?.[when*12-1]?.balance ?? remainingLoanBalance(seniorLoan,a.ratePct,a.amortYears,Math.max(0,when*12-a.ioMonths)) : 0,
    monthlyFlows?12:1) : standardWaterfall;
  const allocations=waterfall.partnership?.rows;
  if(allocations && monthlyFlows){
    monthlyFlows.forEach((m,i)=>{const row=allocations[i+1];m.lp=row.lp;m.gp=row.gp;});
  }
  return {
    totalDevelopmentCost: Math.round(totalDevelopmentCost),
    closingCosts: Math.round(closingCosts),
    hardCosts: Math.round(hardCosts),
    softCosts: Math.round(softCosts),
    contingency: Math.round(contingency),
    seniorLoan,
    totalEquity: Math.round(totalEquity),
    year1Noi: Math.round(year1Noi),
    stabilizedNoi: Math.round(stabilizedNoi),
    goingInCapPct,
    stabilizedYocPct,
    devSpreadBps,
    residualLandValue,
    exitValuation: Math.round(exitValuation),
    unleveredIrrPct,
    leveredIrrPct,
    equityMultiple,
    avgCocPct,
    year1CocPct,
    year1Dscr,
    stabilizedDscr,
    year1DebtYieldPct,
    breakEvenOccPct,
    rentGapPct,
    debtSizing: {
      requestedLoan: Math.round(ltcConstrainedLoan),
      ltcConstrainedLoan: Math.round(ltcConstrainedLoan),
      ltvConstrainedLoan: Math.round(ltvConstrainedLoan),
      dscrConstrainedLoan: Math.round(dscrConstrainedLoan),
      debtYieldConstrainedLoan: Math.round(debtYieldConstrainedLoan),
      bindingLoanAmount: seniorLoan,
      bindingConstraint: binding.name,
      actualLtcPct: round2((seniorLoan / totalDevelopmentCost) * 100),
      actualLtvPct: round2((seniorLoan / valuationBasis) * 100),
      year1Dscr,
      stabilizedDscr,
      year1DebtYieldPct,
      stabilizedDebtYieldPct,
      ioAnnualDebtService: Math.round(ioAnnualDebtService),
      amortAnnualDebtService: Math.round(amortAnnualDebtService),
    },
    monthlyFlows,
    cashFlows,
    waterfall,
  };
}

type ModelInputs = {
  deal: DealRow;
  assumptionsOverride?: DealAssumptionsRecord;
  buyBox: BuyBoxRow;
  documents: Omit<DealDocumentRow, "rawContent">[];
  allDeals: DealRow[];
  compsCount: number;
};

function baseCase(params: ModelInputs) {
  const { deal, buyBox, documents, allDeals, compsCount } = params;
  const requested = params.assumptionsOverride ?? deal.assumptions;
  const a = effectiveRents({...requested, ltcPct: Math.min(requested.ltcPct,buyBox.maxLtcPct)});
  const units = Math.max(1, a.units);
  const sqft = Math.max(1, a.totalSqft || units * 900);


  const bidOps = a.operatingPlan?.enabled ? operatingMonths(a,a.rentGrowthPct,1) : undefined;
  const core = runCoreDcf(a, deal.strategy, undefined, bidOps);
  const { ceiling: ceilingOffer, bidAnalysis } = reverseUnderwrite(a, buyBox,
    price => projectDcf({...a, askingPrice: price}, deal.strategy, undefined, bidOps), bidOps ? monthlyIrr : calculateIrrPct);
  const supportedOffer = ceilingOffer;
  // Negotiating policy, not valuation: never target more than the seller asks.
  const targetOffer = Math.max(0, Math.floor(Math.min(a.askingPrice,ceilingOffer * 0.95)));
  const openingOffer = Math.floor(targetOffer * 0.93);
  const spreadDollars = ceilingOffer - a.askingPrice;
  const spreadPct = round2(
    a.askingPrice > 0 ? (spreadDollars / a.askingPrice) * 100 : 0,
  );

  // Buy Box Scoring (0-100 across IRR, Dev Spread, DSCR, Basis / Value Creation)
  const irrScore = Math.round(
    clamp(((core.leveredIrrPct - (buyBox.minLeveredIrrPct - 6)) / 10) * 100, 0, 100),
  );
  const devSpreadScore = Math.round(
    clamp(((core.devSpreadBps - (buyBox.minDevSpreadBps - 125)) / 200) * 100, 0, 100),
  );
  const dscrScore = core.seniorLoan === 0 ? 100 : Math.round(
    clamp(((core.stabilizedDscr - (buyBox.minDscr - 0.35)) / 0.55) * 100, 0, 100),
  );
  const valueCreationPct =
    core.totalDevelopmentCost > 0
      ? ((core.exitValuation - core.totalDevelopmentCost) / core.totalDevelopmentCost) * 100
      : 0;
  const basisSpreadScore = Math.round(
    clamp(((spreadPct + valueCreationPct * 0.5 + 10) / 30) * 100, 0, 100),
  );
  const total = Math.round(
    0.35 * irrScore +
      0.25 * devSpreadScore +
      0.2 * dscrScore +
      0.2 * basisSpreadScore,
  );

  // Hard limits: a deal that breaches either can never be STRONG ADVANTAGE.
  const failedLimits: string[] = [];
  if (a.askingPrice > ceilingOffer) {
    failedLimits.push(
      `asking price $${(a.askingPrice / 1e6).toFixed(2)}M is above the $${(ceilingOffer / 1e6).toFixed(2)}M offer ceiling`,
    );
  }
  if (core.devSpreadBps < buyBox.minDevSpreadBps) {
    failedLimits.push(
      `${core.devSpreadBps} bps yield spread is below the ${buyBox.minDevSpreadBps} bps minimum`,
    );
  }

  let verdict: "STRONG ADVANTAGE" | "NEGOTIATE" | "PASS" = "NEGOTIATE";
  if (
    !ceilingOffer || a.askingPrice <= 0 ||
    core.leveredIrrPct < buyBox.minLeveredIrrPct - 4 ||
    (core.seniorLoan > 0 && core.stabilizedDscr < 1.05) ||
    total < buyBox.negotiateScore
  ) {
    verdict = "PASS";
  } else if (
    total >= buyBox.strongAdvantageScore &&
    core.leveredIrrPct >= buyBox.minLeveredIrrPct &&
    (core.seniorLoan === 0 || core.stabilizedDscr >= buyBox.minDscr) &&
    failedLimits.length === 0
  ) {
    verdict = "STRONG ADVANTAGE";
  }

  // Real Cross-Document Reconciliation from parsed OM / Rent Roll / T-12
  const omDoc = documents.find((d) => d.docType === "om");
  const rrDoc = documents.find((d) => d.docType === "rent_roll");
  const t12Doc = documents.find((d) => d.docType === "t12");

  const makeReconRow = (
    field: string,
    omV: number | null | undefined,
    rrV: number | null | undefined,
    t12V: number | null | undefined,
    formatter: (v: number) => string,
    tolerancePct: number,
  ) => {
    const vals = [omV, rrV, t12V].filter(
      (v): v is number => typeof v === "number" && Number.isFinite(v),
    );
    if (vals.length < 2) {
      return {
        field,
        omValue: omV != null ? formatter(omV) : null,
        rentRollValue: rrV != null ? formatter(rrV) : null,
        t12Value: t12V != null ? formatter(t12V) : null,
        variancePct: null,
        matches: false,
        severity: "missing" as const,
        note: "Upload at least two source documents (OM, Rent Roll, T-12) to verify cross-document tie-out.",
      };
    }
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const variancePct = round2(((maxV - minV) / Math.max(1, Math.abs(minV))) * 100);
    const matches = variancePct <= tolerancePct;
    const severity = matches
      ? ("pass" as const)
      : variancePct > tolerancePct * 3
        ? ("critical" as const)
        : ("warning" as const);
    return {
      field,
      omValue: omV != null ? formatter(omV) : null,
      rentRollValue: rrV != null ? formatter(rrV) : null,
      t12Value: t12V != null ? formatter(t12V) : null,
      variancePct,
      matches,
      severity,
      note: matches
        ? `Ties within ${tolerancePct}% tolerance (Δ ${variancePct.toFixed(1)}%).`
        : `Variance of ${variancePct.toFixed(1)}% exceeds ${tolerancePct}% threshold — audit source line items before LOI.`,
    };
  };

  const reconciliation = [
    makeReconRow(
      "Unit Count",
      omDoc?.extractedUnits,
      rrDoc?.extractedUnits,
      t12Doc?.extractedUnits,
      (v) => `${Math.round(v)} units`,
      0.5,
    ),
    makeReconRow(
      "In-Place Avg Rent",
      omDoc?.extractedInPlaceRent,
      rrDoc?.extractedInPlaceRent,
      t12Doc?.extractedInPlaceRent,
      (v) => `$${Math.round(v).toLocaleString()}/mo`,
      2.5,
    ),
    makeReconRow(
      "Trailing NOI",
      omDoc?.extractedTrailingNoi,
      rrDoc?.extractedTrailingNoi,
      t12Doc?.extractedTrailingNoi,
      (v) => `$${Math.round(v).toLocaleString()}`,
      3.0,
    ),
    makeReconRow(
      "OpEx Ratio",
      omDoc?.extractedOpexRatioPct,
      rrDoc?.extractedOpexRatioPct,
      t12Doc?.extractedOpexRatioPct,
      (v) => `${v.toFixed(1)}%`,
      4.0,
    ),
  ];

  // Rate freshness
  const rateFreshnessBps = Math.round(
    (a.ratePct - BENCHMARK_AGENCY_RATE_PCT) * 100,
  );

  // Verification Boundary Items
  const critReconCount = reconciliation.filter(
    (r) => r.severity === "critical" || r.severity === "warning",
  ).length;
  const missingDocs = ["om", "rent_roll", "t12"].filter(
    (t) => !documents.some((d) => d.docType === t),
  );

  const coverage = 3 - missingDocs.length;
  const canCompare = coverage >= 2 && reconciliation.some(r => r.severity !== "missing");
  // Dynamic model confidence score
  let modelConfidencePct = 62;
  modelConfidencePct += coverage * 10;
  if (compsCount >= 3) modelConfidencePct += 8;
  if (Math.abs(rateFreshnessBps) <= 35) modelConfidencePct += 5;
  modelConfidencePct -= critReconCount * 10;
  modelConfidencePct = clamp(modelConfidencePct, 35, 96);

  return {deal,buyBox,allDeals,compsCount,requested,a,units,sqft,core,bidOps,ceilingOffer,bidAnalysis,supportedOffer,targetOffer,openingOffer,spreadDollars,spreadPct,irrScore,devSpreadScore,dscrScore,basisSpreadScore,total,failedLimits,verdict,reconciliation,rateFreshnessBps,critReconCount,missingDocs,coverage,canCompare,modelConfidencePct};
}

export function headline(params: ModelInputs) {
  const {core, verdict, total, modelConfidencePct, reconciliation} = baseCase(params);
  return {metrics: core, verdict, scores:{total}, modelConfidencePct, reconciliation};
}

type Grids = Pick<import("@workspace/api-zod").UnderwritingReport, "sensitivityExitVsRent"|"sensitivityCapexVsExit">;
export function buildUnderwritingReport(params: ModelInputs, signedGrids?: Grids) {
  const {deal,buyBox,allDeals,compsCount,requested,a,units,sqft,core,bidOps,ceilingOffer,bidAnalysis,supportedOffer,targetOffer,openingOffer,spreadDollars,spreadPct,irrScore,devSpreadScore,dscrScore,basisSpreadScore,total,failedLimits,verdict,reconciliation,rateFreshnessBps,critReconCount,missingDocs,coverage,canCompare,modelConfidencePct} = baseCase(params);
  const baseVerdictLine =
    verdict === "STRONG ADVANTAGE"
      ? `Clears ${buyBox.name} hurdles (${core.leveredIrrPct.toFixed(1)}% levered IRR, ${core.equityMultiple.toFixed(2)}x EMx, +${core.devSpreadBps} bps YoC spread). Advance to LOI and lock agency rate.`
      : verdict === "NEGOTIATE"
        ? `Workable at a retraded basis. Target $${(targetOffer / 1e6).toFixed(2)}M within the ${bidAnalysis.binding} limit.`
        : `Fails ${buyBox.name} return or coverage gates (${core.leveredIrrPct.toFixed(1)}% IRR, ${core.stabilizedDscr.toFixed(2)}x DSCR). Pass and track for reprice.`;

  const limitNote = `Not eligible for Strong Advantage: ${failedLimits.join("; ")}.`;
  const verdictLine = !ceilingOffer ? `No bid. ${bidAnalysis.reason}` : a.askingPrice <= 0 ? 'Enter a positive asking price to evaluate a bid.' :
    failedLimits.length === 0
      ? baseVerdictLine
      : verdict === "PASS"
        ? `${baseVerdictLine} ${limitNote}`
        : `${limitNote} Negotiate toward the $${(targetOffer / 1e6).toFixed(2)}M target.`;

  // Scenarios consume only property metrics. Renovation budgets are funded
  // at close (projectDcf still scales basis); cash flows depend on growth,
  // not the renovation display column. Never reuse this for a monthly ledger.
  const schedules = new Map<number, NonNullable<typeof bidOps>>();
  if (bidOps) schedules.set(a.rentGrowthPct,bidOps);
  function scenario(delta: NonNullable<Parameters<typeof projectDcf>[2]>) {
    const growth = a.rentGrowthPct + (delta.rentGrowthDeltaPct ?? 0);
    if (bidOps && !schedules.has(growth)) schedules.set(growth, operatingMonths(a,growth,1));
    const p = projectDcf(a,deal.strategy,delta,schedules.get(growth));
    const stabilizedYocPct = round2(p.stabilizedNoi / p.totalDevelopmentCost * 100);
    return {
      leveredIrrPct: (bidOps ? monthlyIrr : calculateIrrPct)(p.leveredSeries),
      equityMultiple: equityRatio(p.leveredSeries), stabilizedYocPct,
      devSpreadBps: Math.round((stabilizedYocPct-p.exitCapPct)*100),
      stabilizedDscr: round2(p.amortAnnualDebtService>0?p.stabilizedNoi/p.amortAnnualDebtService:0),
    };
  }
  // Bear / Base / Bull Scenarios
  const bear = scenario({
    rentGrowthDeltaPct: -1.5,
    exitCapDeltaPct: 0.5,
    hardCostDeltaPct: 12,
  });
  const bull = scenario({
    rentGrowthDeltaPct: 1.25,
    exitCapDeltaPct: -0.35,
    hardCostDeltaPct: -5,
  });

  const scenarios = [
    {
      name: "Downside (Bear)",
      rentGrowthPct: round2(a.rentGrowthPct - 1.5),
      exitCapPct: round2(a.exitCapPct + 0.5),
      hardCostDeltaPct: 12,
      leveredIrrPct: bear.leveredIrrPct,
      equityMultiple: bear.equityMultiple,
      stabilizedYocPct: bear.stabilizedYocPct,
      devSpreadBps: bear.devSpreadBps,
      dscr: bear.stabilizedDscr,
    },
    {
      name: "Underwritten (Base)",
      rentGrowthPct: round2(a.rentGrowthPct),
      exitCapPct: round2(a.exitCapPct),
      hardCostDeltaPct: 0,
      leveredIrrPct: core.leveredIrrPct,
      equityMultiple: core.equityMultiple,
      stabilizedYocPct: core.stabilizedYocPct,
      devSpreadBps: core.devSpreadBps,
      dscr: core.stabilizedDscr,
    },
    {
      name: "Upside (Bull)",
      rentGrowthPct: round2(a.rentGrowthPct + 1.25),
      exitCapPct: round2(a.exitCapPct - 0.35),
      hardCostDeltaPct: -5,
      leveredIrrPct: bull.leveredIrrPct,
      equityMultiple: bull.equityMultiple,
      stabilizedYocPct: bull.stabilizedYocPct,
      devSpreadBps: bull.devSpreadBps,
      dscr: bull.stabilizedDscr,
    },
  ];

  // 2D Sensitivity Matrix 1: Exit Cap vs Rent Growth
  const exitCapRows = [-0.5, -0.25, 0, 0.25, 0.5].map((d) =>
    round2(a.exitCapPct + d),
  );
  const rentGrowthCols = [-1.5, -0.75, 0, 0.75, 1.5].map((d) =>
    round2(a.rentGrowthPct + d),
  );
  const sensitivityExitVsRent = signedGrids?.sensitivityExitVsRent ?? {
    title: "Levered IRR & EMx — Exit Cap Rate vs. Annual Rent Growth",
    rowLabel: "Exit Cap %",
    colLabel: "Rent Growth %",
    rowValues: exitCapRows,
    colValues: rentGrowthCols,
    cells: exitCapRows.map((ec) =>
      rentGrowthCols.map((rg) => {
        const s = scenario({
          exitCapDeltaPct: ec - a.exitCapPct,
          rentGrowthDeltaPct: rg - a.rentGrowthPct,
        });
        return {
          rowValue: ec,
          colValue: rg,
          leveredIrrPct: s.leveredIrrPct,
          equityMultiple: s.equityMultiple,
          devSpreadBps: s.devSpreadBps,
          dscr: s.stabilizedDscr,
        };
      }),
    ),
  };

  // 2D Sensitivity Matrix 2: Hard Cost / CapEx Overrun vs Exit Cap
  const capexRows = [-10, 0, 10, 20];
  const sensitivityCapexVsExit = signedGrids?.sensitivityCapexVsExit ?? {
    title: "Development Spread & IRR — Hard Cost Variance vs. Exit Cap",
    rowLabel: "Hard Cost Δ%",
    colLabel: "Exit Cap %",
    rowValues: capexRows,
    colValues: exitCapRows,
    cells: capexRows.map((hc) =>
      exitCapRows.map((ec) => {
        const s = scenario({
          hardCostDeltaPct: hc,
          exitCapDeltaPct: ec - a.exitCapPct,
        });
        return {
          rowValue: hc,
          colValue: ec,
          leveredIrrPct: s.leveredIrrPct,
          equityMultiple: s.equityMultiple,
          devSpreadBps: s.devSpreadBps,
          dscr: s.stabilizedDscr,
        };
      }),
    ),
  };

  // Cross-check published metrics against the cash flows.
  const pricePerUnit = Math.round(a.askingPrice / units);
  const costPerUnit = Math.round(core.totalDevelopmentCost / units);
  const costPerSqft = round2(core.totalDevelopmentCost / sqft);

  const computationAudit = financialChecks(a, core, pricePerUnit);

  const activePipeline = allDeals.filter(d => d.stage !== "passed");
  // Use the same all-in basis as the dashboard, including funded improvements.
  const basis = (rows: DealRow[]) => rows.reduce((sum, d) => {
    const x = d.id === deal.id ? requested : d.assumptions;
    const hard = x.hardCosts + renoBudget(x);
    return sum + Math.round(x.askingPrice * (1 + x.closingCostPct / 100) +
      hard * (1 + x.softCostsPct / 100) * (1 + x.contingencyPct / 100));
  }, 0);
  const totalBasis = basis(activePipeline);
  function concentration(dimension:string, label:string, rows:DealRow[], limitCount:number, limitExposurePct:number) {
    const currentExposureDollars = basis(rows);
    const share = totalBasis ? currentExposureDollars * 100 / totalBasis : 0;
    const withinLimit = rows.length <= limitCount && share <= limitExposurePct;
    return {dimension, label, currentExposureDollars, currentCount:rows.length, limitCount, limitExposurePct, withinLimit,
      note:`${rows.length}/${limitCount} active deals${rows.length > limitCount ? " (policy breach)" : ""}. ${round2(share)}% of pipeline basis vs ${limitExposurePct}% advisory threshold${share > limitExposurePct ? " (exceeded)" : ""}.`};
  }
  const portfolioChecks = [
    concentration("Market Concentration",deal.market,activePipeline.filter(d=>d.market.toLowerCase()===deal.market.toLowerCase()),buyBox.maxMarketConcentrationCount,35),
    concentration("Asset Class Concentration",deal.assetType.toUpperCase(),activePipeline.filter(d=>d.assetType===deal.assetType),buyBox.maxAssetTypeConcentrationCount,60),
  ];

  const verificationItems = [
    {
      item: "Source Document Coverage (OM / Rent Roll / T-12)",
      status:
        missingDocs.length === 0
          ? ("verified" as const)
          : coverage > 0
            ? ("flagged" as const)
            : ("not_performed" as const),
      source: `${coverage}/3 uploaded`,
      note:
        missingDocs.length === 0
          ? "Full underwriting package ingested and parsed."
          : `Missing: ${missingDocs.join(", ").toUpperCase()}.`,
    },
    {
      item: "Cross-Document Reconciliation Sweep",
      status:
        !canCompare
          ? ("not_performed" as const)
          : critReconCount === 0
            ? ("verified" as const)
            : ("flagged" as const),
      source: "OM vs. Rent Roll vs. T-12",
      note:
        !canCompare
          ? "Requires matching fields from at least two different document types."
          : critReconCount === 0
            ? "All parsed figures tie within tolerance."
            : `${critReconCount} material variance(s) detected across source documents.`,
    },
    {
      item: "Cash Flow Reconciliation",
      status: computationAudit.every((c) => c.passed)
        ? ("verified" as const)
        : ("flagged" as const),
      source: "Reported cash flows and financing",
      note: "Checks sources and uses, operating income, returns and net sale proceeds against cash flows within rounding tolerance.",
    },
    {
      item: "Debt Sizing Binding Constraint",
      status:
        core.debtSizing.actualLtcPct <= buyBox.maxLtcPct
          ? ("verified" as const)
          : ("flagged" as const),
      source: core.debtSizing.bindingConstraint,
      note: `Sized to $${(core.seniorLoan / 1e6).toFixed(2)}M (${core.debtSizing.actualLtcPct}% LTC / ${core.debtSizing.stabilizedDscr}x stab. DSCR).`,
    },
    {
      item: "Rate difference from model assumption",
      status:
        Math.abs(rateFreshnessBps) <= 35
          ? ("verified" as const)
          : ("flagged" as const),
      source: `ACQ assumption · 2026-12-24 (${BENCHMARK_AGENCY_RATE_PCT}%)`,
      note: `Modeled ${a.ratePct.toFixed(2)}% (${rateFreshnessBps >= 0 ? "+" : ""}${rateFreshnessBps} bps vs. assumption, not a quote).`,
    },
    {
      item: "Verified Sales & Rent Comps",
      status: compsCount >= 3 ? ("verified" as const) : ("flagged" as const),
      source: `${compsCount} comps logged`,
      note:
        compsCount >= 3
          ? "Sufficient comp density to anchor exit cap and market rent."
          : "Add at least 3 verified comps before IC submission.",
    },
  ];

  // Advantage Levers
  const levers: Array<{
    title: string;
    detail: string;
    impact: string;
    kind: "upside" | "execution" | "risk";
  }> = [];

  if (core.devSpreadBps >= buyBox.minDevSpreadBps) {
    levers.push({
      kind: "upside",
      title: "Institutional Yield-on-Cost Spread",
      detail: `Stabilized YoC of ${core.stabilizedYocPct.toFixed(2)}% clears the ${a.exitCapPct.toFixed(2)}% exit cap by +${core.devSpreadBps} bps, creating immediate untrended value upon stabilization.`,
      impact: `+${core.devSpreadBps} bps`,
    });
  }
  if (core.rentGapPct >= 8) {
    levers.push({
      kind: "upside",
      title: "Mark-to-Market Loss-to-Lease Capture",
      detail: `In-place rents ($${a.currentRent.toLocaleString()}/mo) sit ${core.rentGapPct.toFixed(1)}% below market ($${a.marketRent.toLocaleString()}/mo), ${bidOps ? "with rent changes driven by the turn schedule." : "driving organic NOI growth over Years 1–2."}`,
      impact: `+$${Math.round(units * (a.marketRent - a.currentRent) * 12).toLocaleString()}/yr`,
    });
  }
  if (core.waterfall.gpPromoteDollars > 0) {
    levers.push({
      kind: "upside",
      title: "Sponsor Promote Alignment",
      detail: `Base case delivers ${core.waterfall.lpIrrPct.toFixed(1)}% net LP IRR (${core.waterfall.lpEquityMultiple.toFixed(2)}x EMx) while unlocking $${(core.waterfall.gpPromoteDollars / 1e6).toFixed(2)}M in GP promote.`,
      impact: `${core.waterfall.gpIrrPct.toFixed(1)}% GP IRR`,
    });
  }
  if (core.debtSizing.bindingConstraint !== "LTC Constraint") {
    levers.push({
      kind: "execution",
      title: `Proceeds Capped by ${core.debtSizing.bindingConstraint}`,
      detail: `Requested ${a.ltcPct}% LTC was haircut to ${core.debtSizing.actualLtcPct}% LTC ($${(core.seniorLoan / 1e6).toFixed(2)}M) by ${core.debtSizing.bindingConstraint}. Negotiate IO extension or lower rate to recover proceeds.`,
      impact: `${core.debtSizing.actualLtcPct}% LTC`,
    });
  }
  if (core.breakEvenOccPct > 80) {
    levers.push({
      kind: "risk",
      title: "Elevated Break-Even Occupancy",
      detail: `Year 1 break-even occupancy sits at ${core.breakEvenOccPct.toFixed(1)}%, leaving thin cushion for lease-up friction or concession spikes.`,
      impact: `${core.breakEvenOccPct.toFixed(1)}% BE`,
    });
  }
  if (core.devSpreadBps < 100) {
    levers.push({
      kind: "risk",
      title: "Compressed Development Margin",
      detail: `Yield-on-Cost spread of ${core.devSpreadBps} bps leaves insufficient buffer against exit cap expansion (+50 bps Bear case drops IRR to ${bear.leveredIrrPct.toFixed(1)}%).`,
      impact: `${bear.leveredIrrPct.toFixed(1)}% Bear IRR`,
    });
  }
  if (critReconCount > 0) {
    levers.push({
      kind: "risk",
      title: "Unresolved Document Variance",
      detail: `${critReconCount} metric(s) disagree between parsed OM, Rent Roll, and T-12. Confirm true trailing NOI before binding earnest money.`,
      impact: `${critReconCount} flags`,
    });
  }

  const capital=core.waterfall.partnership;
  const dollars=(n:number)=>`$${Math.round(n).toLocaleString("en-US")}`;
  const narrative = [
    ...(capital ? [`Preferred equity: ${dollars(capital.preferredCapital)} at ${a.partnership!.couponPct}% simple cumulative; paid ${dollars(capital.preferredPaid)}, unpaid at sale ${dollars(capital.shortfall)}. GP catch-up ${dollars(capital.catchup)}. Sponsor fees ${dollars(capital.fees)}; net sponsor profit including fees ${dollars(capital.sponsorProfit)}. ${capital.refiYear?`Year ${capital.refiYear} interest-only refinance: ${dollars(capital.refiLoan)} less payoff ${dollars(capital.refiPayoff)} and fees ${dollars(capital.refiFees)} = ${dollars(capital.refiNet)} net. Partnership financing IRR ${capital.leveredIrrPct}%. Acquisition returns and offer exclude refinancing.`:''}`] : []),
    ...(bidOps ? [`Monthly model: ${a.operatingPlan!.rentRoll.length} rent roll lines, ${a.operatingPlan!.expenses.length} expense lines. $${renoBudget(a).toLocaleString("en-US")} in unit improvements funded at close. IRRs are annualized from monthly flows. Exit uses forward twelve-month NOI of $${Math.round(bidOps.forward).toLocaleString("en-US")}.`] : []),
    `${deal.dealName} (${deal.address}, ${deal.market}) is modeled as a ${units}-unit ${deal.strategy.replace(/_/g, " ")} ${deal.assetType} execution with a total development cost of $${(core.totalDevelopmentCost / 1e6).toFixed(2)}M ($${Math.round(costPerUnit).toLocaleString()}/unit, $${costPerSqft.toFixed(0)}/SF). Under the ${buyBox.name} (${buyBox.versionTag}) buy box, the deal scores ${total}/100 with a verdict of ${verdict}.`,
    `Over a ${a.holdYears}-year hold at ${a.rentGrowthPct.toFixed(1)}% annual rent growth and a ${a.exitCapPct.toFixed(2)}% exit cap, the asset projects ${core.stabilizedYocPct.toFixed(2)}% Stabilized Yield-on-Cost (+${core.devSpreadBps} bps spread to exit), ${core.unleveredIrrPct.toFixed(1)}% Unlevered IRR, ${core.leveredIrrPct.toFixed(1)}% Levered IRR, and ${core.equityMultiple.toFixed(2)}x Equity Multiple. Senior debt is constrained by ${core.debtSizing.bindingConstraint} at $${(core.seniorLoan / 1e6).toFixed(2)}M (${core.debtSizing.actualLtcPct}% LTC, ${core.debtSizing.stabilizedDscr.toFixed(2)}x stabilized DSCR, ${core.debtSizing.stabilizedDebtYieldPct.toFixed(1)}% Debt Yield).`,
    `Equity capitalization requires $${(core.totalEquity / 1e6).toFixed(2)}M (${capital?"common split: ":""}${a.lpEquitySplitPct}% LP / ${100 - a.lpEquitySplitPct}% GP), generating ${core.waterfall.lpIrrPct.toFixed(1)}% net LP IRR (${core.waterfall.lpEquityMultiple.toFixed(2)}x EMx) and ${core.waterfall.gpIrrPct.toFixed(1)}% GP IRR with $${(core.waterfall.gpPromoteDollars / 1e6).toFixed(2)}M in sponsor promote. ${targetOffer ? `Opening $${openingOffer.toLocaleString("en-US")}, target $${targetOffer.toLocaleString("en-US")}, maximum allowable offer $${ceilingOffer.toLocaleString("en-US")} (${bidAnalysis.binding}).` : `No bid. ${bidAnalysis.reason || 'Check the asking price.'}`}`,
  ];

  return {
    bidAnalysis,
    refNo: `ACQ4-${deal.id.slice(0, 6).toUpperCase()}`,
    generatedAt: new Date().toISOString(),
    buyBoxVersion: buyBox.versionTag,
    buyBoxName: buyBox.name,
    verdict,
    verdictLine,
    scores: {
      irrScore,
      devSpreadScore,
      dscrScore,
      basisSpreadScore,
      total,
    },
    modelConfidencePct,
    metrics: {
      totalDevelopmentCost: core.totalDevelopmentCost,
      closingCosts: core.closingCosts,
      hardCosts: core.hardCosts,
      softCosts: core.softCosts,
      contingency: core.contingency,
      totalEquity: core.totalEquity,
      seniorLoan: core.seniorLoan,
      pricePerUnit,
      costPerUnit,
      costPerSqft,
      goingInCapPct: core.goingInCapPct,
      stabilizedYocPct: core.stabilizedYocPct,
      exitCapPct: round2(a.exitCapPct),
      devSpreadBps: core.devSpreadBps,
      residualLandValue: core.residualLandValue,
      unleveredIrrPct: core.unleveredIrrPct,
      leveredIrrPct: core.leveredIrrPct,
      equityMultiple: core.equityMultiple,
      avgCocPct: core.avgCocPct,
      year1CocPct: core.year1CocPct,
      year1Dscr: core.year1Dscr,
      stabilizedDscr: core.stabilizedDscr,
      year1DebtYieldPct: core.year1DebtYieldPct,
      breakEvenOccPct: core.breakEvenOccPct,
      rentGapPct: core.rentGapPct,
      year1Noi: core.year1Noi,
      stabilizedNoi: core.stabilizedNoi,
      exitValuation: core.exitValuation,
      supportedOffer,
      ceilingOffer,
      openingOffer,
      targetOffer,
      spreadDollars,
      spreadPct,
    },
    debtSizing: core.debtSizing,
    monthlyFlows: core.monthlyFlows,
    cashFlows: core.cashFlows,
    waterfall: core.waterfall,
    scenarios,
    sensitivityExitVsRent,
    sensitivityCapexVsExit,
    levers: levers.slice(0, 6),
    reconciliation,
    computationAudit,
    verificationItems,
    portfolioChecks,
    rateFreshnessBps,
    benchmarkAgencyRatePct: BENCHMARK_AGENCY_RATE_PCT,
    narrative,
  };
}

export function generateIcMemoAndLoi(
  deal: DealRow,
  report: ReturnType<typeof buildUnderwritingReport>,
) {
  const m = report.metrics;
  const w = report.waterfall;
  const d = report.debtSizing;

  const icMemoMarkdown = `# INVESTMENT COMMITTEE MEMORANDUM — ${deal.dealName.toUpperCase()}
**Reference:** ${report.refNo} | **Buy Box:** ${report.buyBoxName} (${report.buyBoxVersion}) | **Date:** ${new Date(report.generatedAt).toLocaleDateString("en-US")}
**Verdict:** **${report.verdict}** (Score: ${report.scores.total}/100 | Model Confidence: ${report.modelConfidencePct}%)

${report.verdictLine}

---

## 1. Executive Summary
- **Asset:** ${deal.dealName}, ${deal.address} (${deal.market})
- **Strategy / Asset Type:** ${deal.strategy.replace(/_/g, " ").toUpperCase()} · ${deal.assetType.toUpperCase()} · ${deal.assumptions.units} Units
- **Total Development Cost:** $${m.totalDevelopmentCost.toLocaleString()} ($${m.costPerUnit.toLocaleString()}/unit | $${m.costPerSqft.toFixed(0)}/SF)
- **Returns (${deal.assumptions.holdYears}-Yr Hold):** **${m.leveredIrrPct.toFixed(1)}% Levered IRR** · **${m.equityMultiple.toFixed(2)}x EMx** · **${m.unleveredIrrPct.toFixed(1)}% Unlevered IRR**
- **Development Margin:** **${m.stabilizedYocPct.toFixed(2)}% Stabilized YoC** vs. **${m.exitCapPct.toFixed(2)}% Exit Cap** (**+${m.devSpreadBps} bps spread**)
- **Residual Land Value:** $${m.residualLandValue.toLocaleString()} vs. Asking Price $${deal.assumptions.askingPrice.toLocaleString()}

${report.narrative.map((p) => `${p}\n`).join("\n")}

## 2. Capital Stack & Debt Sizing
| Component | Amount | % of Cost / Notes |
|---|---:|---|
| Senior Debt (${d.bindingConstraint}) | $${m.seniorLoan.toLocaleString()} | ${d.actualLtcPct.toFixed(1)}% LTC · ${deal.assumptions.ratePct.toFixed(2)}% · ${deal.assumptions.ioMonths}m IO |
${w.partnership?`| Preferred capital | $${Math.round(w.partnership.preferredCapital).toLocaleString()} | Senior to common equity |\n`:""}| LP Equity (${deal.assumptions.lpEquitySplitPct}% of common) | $${Math.round(-w.partnerCashFlows[0].lp).toLocaleString()} | Net LP IRR: ${w.lpIrrPct.toFixed(1)}% · ${w.lpEquityMultiple.toFixed(2)}x EMx |
| GP Co-Invest (${100 - deal.assumptions.lpEquitySplitPct}% of common) | $${Math.round(-w.partnerCashFlows[0].gp).toLocaleString()} | GP IRR: ${w.gpIrrPct.toFixed(1)}% · Promote: $${Math.round(w.gpPromoteDollars).toLocaleString()} |
| **Total Capitalization** | **$${m.totalDevelopmentCost.toLocaleString()}** | **100.0%** |

## 3. Scenario Matrix (Bear / Base / Bull)
| Scenario | Rent Growth | Exit Cap | Hard Cost Δ | Levered IRR | Equity Multiple | Dev Spread |
|---|---:|---:|---:|---:|---:|---:|
${report.scenarios.map((s) => `| ${s.name} | ${s.rentGrowthPct.toFixed(1)}% | ${s.exitCapPct.toFixed(2)}% | ${s.hardCostDeltaPct >= 0 ? "+" : ""}${s.hardCostDeltaPct}% | **${s.leveredIrrPct.toFixed(1)}%** | ${s.equityMultiple.toFixed(2)}x | ${s.devSpreadBps >= 0 ? "+" : ""}${s.devSpreadBps} bps |`).join("\n")}

## 4. Reverse Underwriting
${m.ceilingOffer ? `Maximum allowable offer: **$${m.ceilingOffer.toLocaleString("en-US")}** · Binding: ${report.bidAnalysis.binding}` : report.bidAnalysis.reason}

| Constraint | Minimum | Price limit | At maximum bid |
|---|---:|---:|---:|
${report.bidAnalysis.gates.map(g=>`| ${g.name} | ${g.threshold}${g.unit} | ${g.limit===null?'Not binding':g.limit?'$'+g.limit.toLocaleString("en-US"):'No bid'} | ${g.atBid===null?'N/A':g.atBid+g.unit} |`).join("\n")}

## 5. Verification & Risk Flags
${report.verificationItems.map((v) => `- **[${v.status.toUpperCase()}] ${v.item}** (${v.source}): ${v.note}`).join("\n")}
`;

  const loiDraftMarkdown = !m.openingOffer ? "No LOI — no positive offer available." : `# NON-BINDING LETTER OF INTENT (LOI)
**Date:** ${new Date(report.generatedAt).toLocaleDateString("en-US")}
**Property:** ${deal.dealName} — ${deal.address}, ${deal.market} (${deal.assumptions.units} Units)
**Broker / Seller Contact:** ${deal.brokerName || "Listing Broker"}

---

1. **Purchase Price:** Purchaser proposes a purchase price of **$${m.openingOffer.toLocaleString()}** ($${Math.round(m.openingOffer / Math.max(1, deal.assumptions.units)).toLocaleString()}/unit).
2. **Earnest Money Deposit:** 1.5% of Purchase Price ($${Math.round(m.openingOffer * 0.015).toLocaleString()}) deposited in escrow within 3 business days of PSA execution, fully refundable during the Due Diligence Period.
3. **Due Diligence Period:** 30 calendar days from receipt of complete Seller Deliverables (certified Rent Roll, trailing 24-month operating statements, tax bills, insurance loss runs, environmental Phase I, and ALTA survey).
4. **Financing & Closing:** Closing within 30 days following expiration of the Due Diligence Period, with one 15-day extension option.
5. **Key Contingencies:** Subject to physical inspection, satisfactory cross-document audit of trailing NOI, property tax reassessment verification, and final Investment Committee approval.
`;

  return {
    dealId: deal.id,
    dealName: deal.dealName,
    refNo: report.refNo,
    generatedAt: report.generatedAt,
    icMemoMarkdown,
    loiDraftMarkdown,
  };
}
