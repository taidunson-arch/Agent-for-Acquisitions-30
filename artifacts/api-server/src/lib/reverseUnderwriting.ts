import type { BuyBoxRow, DealAssumptionsRecord } from "@workspace/db";

export type BidProjection = {
  leveredSeries: number[];
  totalDevelopmentCost: number;
  totalEquity: number;
  seniorLoan: number;
  stabilizedNoi: number;
  exitCapPct: number;
  annual: { noi: number; debtService: number }[];
};

// The limits are evaluated on the SAME capital stack at each price, including
// the lender caps. A credit gate may never bind if another cap stops loan growth.
export function reverseUnderwrite(
  a: DealAssumptionsRecord,
  box: BuyBoxRow,
  project: (price: number) => BidProjection,
  irr: (flows: number[]) => number,
) {
  const rates = [
    Math.max(box.minLeveredIrrPct, a.bidIrrPct ?? 0),
    Math.max(box.minEquityMultiple, a.bidMultiple ?? 1),
    Math.max(a.minDscr, box.minDscr, a.bidDscr ?? 0),
    Math.max(a.minDebtYieldPct, a.bidDebtYieldPct ?? 0),
    box.minDevSpreadBps,
  ];
  const names = [
    "Levered IRR",
    "Equity multiple",
    "Minimum DSCR",
    "Minimum debt yield",
    "Yield spread",
  ];
  const units = ["%", "x", "x", "%", " bps"];
  const invalid =
    !rates.every(Number.isFinite) ||
    rates.slice(0, 4).some((n) => n < 0) ||
    a.units < 1 ||
    a.marketRent <= 0 ||
    a.exitCapPct < 3 ||
    a.closingCostPct < 0 ||
    a.ratePct < 0 ||
    a.ltcPct < 0 ||
    a.ltcPct >= 100 ||
    a.maxLtvPct < 0 ||
    a.maxLtvPct > 100 ||
    a.hardCosts < 0 ||
    a.amortYears <= 0 ||
    a.softCostsPct < 0 ||
    a.contingencyPct < 0 ||
    a.dispositionCostPct < 0 ||
    a.dispositionCostPct >= 100;
  const cache = new Map<number, ReturnType<typeof measure>>();
  function measure(price: number) {
    const p = project(price);
    const cf = p.leveredSeries;
    // Discount at the hurdle rather than testing a rounded displayed IRR.
    const npv = cf.reduce(
      (sum, flow, t) => sum + flow / (1 + rates[0] / 100) ** (a.operatingPlan?.enabled ? t/12 : t),
      0,
    );
    const paid = cf.reduce((s, f) => s + Math.max(f, 0), 0);
    const invested = cf.reduce((s, f) => s - Math.min(f, 0), 0);
    const coverage = p.annual.map((y) =>
      y.debtService > 0 ? y.noi / y.debtService : Infinity,
    );
    const yields = p.annual.map((y) =>
      p.seniorLoan > 0 ? (100 * y.noi) / p.seniorLoan : Infinity,
    );
    const values = [
      npv,
      paid / invested,
      Math.min(...coverage),
      Math.min(...yields),
      ((100 * p.stabilizedNoi) / p.totalDevelopmentCost - p.exitCapPct) * 100,
    ];
    const years = [
      0,
      0,
      coverage.indexOf(values[2]) + 1,
      yields.indexOf(values[3]) + 1,
      0,
    ];
    return { p, values, years };
  }
  function test(price: number, i: number) {
    if (!cache.has(price)) cache.set(price, measure(price));
    const v = cache.get(price)!.values[i];
    return v >= (i === 0 ? 0 : rates[i]) - 1e-9;
  }
  // With fixed rents and costs, loan proceeds are nondecreasing and equity
  // and debt service cannot decrease. Find the last qualifying whole dollar.
  function limit(i: number) {
    if (invalid || !test(1, i)) return 0;
    let low = 1,
      high = 1_000_000;
    while (test(high, i)) {
      if (high >= 2 ** 50) return null;
      low = high;
      high *= 2;
    }
    while (high - low > 1) {
      const mid = low + Math.floor((high - low) / 2);
      if (test(mid, i)) low = mid;
      else high = mid;
    }
    return low;
  }
  const limits = names.map((_, i) => limit(i));
  const max = Math.min(...limits.map((x) => x ?? Infinity));
  const ceiling = Number.isFinite(max) ? max : 0;
  const binding = invalid
    ? "Invalid assumptions"
    : names.filter((_, i) => limits[i] === ceiling).join(" · ");
  const bid = ceiling ? measure(ceiling) : null;
  if (bid) bid.values[0] = irr(bid.p.leveredSeries);
  const gates = names.map((name, i) => {
    const atBid =
      bid && Number.isFinite(bid.values[i])
        ? Number(bid.values[i].toFixed(4))
        : null;
    return {
      name,
      unit: units[i],
      threshold: rates[i],
      limit: limits[i],
      atBid,
      year: atBid !== null ? bid!.years[i] : 0,
    };
  });
  return {
    ceiling,
    bidAnalysis: {
      binding,
      maxLtcPct: a.ltcPct,
      gates,
      reason: invalid
        ? "Check costs, units, rent, financing and exit cap (minimum 3%)."
        : ceiling
          ? ""
          : `No positive price meets ${binding || "the required returns"}.`,
      loan: bid?.p.seniorLoan ?? 0,
      equity: Math.round(bid?.p.totalEquity ?? 0),
    },
  };
}
