import type { DealAssumptionsRecord as A } from "@workspace/db";
import type { PartnershipOutcome } from "@workspace/api-zod";

export function partnershipIssue(a: A) {
  const p = a.partnership;
  if (!p) return "";
  if (!(a.holdYears >= 3 && a.holdYears <= 10 && Number.isInteger(a.holdYears)))
    return "Select a whole 3–10 year hold.";
  if (!(
    a.lpEquitySplitPct > 0 &&
    a.lpEquitySplitPct < 100 &&
    a.lpEquitySplitPct >= a.hurdle1LpSplitPct &&
    a.hurdle1LpSplitPct >= a.hurdle2LpSplitPct &&
    a.hurdle2LpSplitPct >= p.residualLpPct &&
    a.hurdle2LpSplitPct > 0
  ))
    return "LP shares must step down from common equity through both hurdles to the residual.";
  if (!(
    a.prefReturnPct >= 0 &&
    a.prefReturnPct < a.hurdle1IrrPct &&
    a.hurdle1IrrPct < a.hurdle2IrrPct &&
    a.hurdle2IrrPct <= 100
  ))
    return "Set increasing LP return hurdles up to 100%.";
  if (p.catchupPct && p.catchupPct <= 100 - a.lpEquitySplitPct)
    return "Catch-up target must exceed the GP common share, or use zero.";
  if (
    p.refiYear &&
    (p.refiYear >= a.holdYears ||
      p.refiLtvPct <= 0 ||
      p.refiCapPct <= 0 ||
      p.refiRatePct <= 0 ||
      a.amortYears <= 0 ||
      a.ratePct < 0 ||
      a.ioMonths < 0)
  )
    return "Refinance before sale with positive LTV, rate and cap rate. Check existing loan terms.";
  return "";
}

type Period = {
  noi: number;
  egi: number;
  debtService: number;
  loanPayoff: number;
  totalUnleveredCf: number;
};
// Financing overlay only: do not give the acquisition bid credit for a future refinance.
export function allocate(
  a: A,
  periods: Period[],
  equity: number,
  oldBalance: number,
  frequency: number,
) {
  const p = a.partnership!;
  const refiYear = p.refiYear,
    when = refiYear * frequency;
  const forward = Math.max(
    0,
    periods.slice(when, when + frequency).reduce((s, r) => s + r.noi, 0),
  );
  const refiLoan = when
    ? Math.floor(
        Math.min(
          (forward * p.refiLtvPct) / p.refiCapPct,
          a.minDscr > 0
            ? (forward * 100) / (p.refiRatePct * a.minDscr)
            : Infinity,
          a.minDebtYieldPct > 0
            ? (forward * 100) / a.minDebtYieldPct
            : Infinity,
        ),
      )
    : 0;
  const refiFees = (refiLoan * p.refiFeePct) / 100,
    refiPayoff = when ? oldBalance : 0,
    refiNet = refiLoan - refiFees - refiPayoff;
  const preferredCapital = (equity * p.preferredPct) / 100;
  let outstanding = preferredCapital,
    accrued = 0;
  const share = a.lpEquitySplitPct / 100,
    common = equity - preferredCapital;
  const rates = [a.prefReturnPct, a.hurdle1IrrPct, a.hurdle2IrrPct];
  const balances = rates.map(() => common * share);
  const splits = [
    share,
    0,
    a.hurdle1LpSplitPct / 100,
    a.hurdle2LpSplitPct / 100,
    p.residualLpPct / 100,
  ];
  const names = [
    `Capital + ${rates[0]}% pref`,
    "GP catch-up",
    `To ${rates[1]}% LP IRR`,
    `To ${rates[2]}% LP IRR`,
    "Residual",
  ];
  const tiers = splits.map((s, i) => ({
    name: names[i],
    lpSharePct: s * 100,
    gpSharePct: (1 - s) * 100,
    lpDollars: 0,
    gpDollars: 0,
    totalDollars: 0,
  }));
  const rows: PartnershipOutcome["rows"] = [
    {
      period: 0,
      available: -equity,
      preferred: -preferredCapital,
      lp: -common * share,
      gp: -common * (1 - share),
      fees: 0,
      refi: 0,
      service: 0,
      payoff: 0,
      catchup: 0,
      accrued,
      outstanding,
    },
  ];
  let calls = common;
  periods.forEach((r, i) => {
    const period = i + 1,
      exit = period === periods.length,
      after = when > 0 && period > when;
    const service = after
      ? (refiLoan * p.refiRatePct) / 100 / frequency
      : r.debtService;
    const payoff = exit ? (after ? refiLoan : r.loanPayoff) : 0;
    const refi = period === when ? refiNet : 0;
    const available = r.totalUnleveredCf - service - payoff + refi;
    const fees = (Math.max(0, r.egi) * p.managementPct) / 100;
    let cash = available - fees;
    // Simple cumulative coupon; principal is callable only at capital events.
    accrued += (outstanding * p.couponPct) / 100 / frequency;
    const coupon = Math.min(Math.max(0, cash), accrued);
    accrued -= coupon;
    cash -= coupon;
    const redemption =
      exit || period === when ? Math.min(outstanding, Math.max(0, cash)) : 0;
    outstanding -= redemption;
    cash -= redemption;
    let lp = 0,
      gp = 0;
    rates.forEach(
      (rate, j) => (balances[j] *= (1 + rate / 100) ** (1 / frequency)),
    );
    const pay = (j: number, limit: number) => {
      const paid = Math.max(0, Math.min(cash, limit)),
        l = paid * splits[j];
      lp += l;
      gp += paid - l;
      cash -= paid;
      const t = tiers[j];
      t.lpDollars += l;
      t.gpDollars += paid - l;
      t.totalDollars += paid;
      balances.forEach((b, k) => (balances[k] = b - l));
      return paid;
    };
    let catchup = 0;
    if (cash < 0) {
      calls -= cash;
      lp = cash * share;
      gp = cash - lp;
      balances.forEach((b, k) => (balances[k] = b - lp));
    } else {
      pay(0, balances[0] / share);
      // Only profit in the pro-rata tier earns catch-up, never returned capital.
      const profit = Math.max(0, tiers[0].totalDollars - calls),
        target = p.catchupPct / 100;
      const due =
        (profit * (target - (1 - share))) / (1 - target) -
        tiers[1].totalDollars;
      catchup = pay(1, due);
      pay(2, balances[1] / splits[2]);
      pay(3, balances[2] / splits[3]);
      pay(4, cash);
    }
    rows.push({
      period,
      available,
      preferred: coupon + redemption,
      accrued,
      outstanding,
      fees,
      refi,
      service,
      payoff,
      lp,
      gp,
      catchup,
    });
  });
  const sum = (key: "preferred" | "lp" | "gp" | "fees", sign = 1) =>
    rows.reduce((s, r) => s + Math.max(0, r[key] * sign), 0);
  const lpEquity = sum("lp", -1),
    gpEquity = sum("gp", -1),
    lpDistributions = sum("lp"),
    gpDistributions = sum("gp"),
    fees = sum("fees");
  const round = (v: number) => Math.round(v * 100) / 100;
  const irr = (key: "lp" | "gp" | "preferred" | "available") => {
    if (!rows.some((r) => r[key] > 0)) return -100;
    const pv = (x: number) =>
      rows.reduce((v, r) => v + r[key] / (1 + x) ** (r.period / frequency), 0);
    // Select the first sign change above zero; otherwise search negative rates.
    let lo = pv(0) >= 0 ? 0 : -0.999999,
      hi = lo === 0 ? 1 : 0;
    while (hi > 0 && pv(hi) > 0 && hi < 1e12) hi *= 2;
    if (pv(lo) < 0) return -100;
    for (let i = 0; i < 80; i++) {
      const m = (lo + hi) / 2;
      if (pv(m) > 0) lo = m;
      else hi = m;
    }
    return round(100 * lo);
  };
  const partnership: PartnershipOutcome = {
    rows,
    preferredCapital,
    preferredPaid: sum("preferred"),
    preferredIrrPct: preferredCapital ? irr("preferred") : 0,
    shortfall: outstanding + accrued,
    fees,
    sponsorProfit: gpDistributions - gpEquity + fees,
    catchup: tiers[1].totalDollars,
    refiLoan,
    refiPayoff,
    refiFees,
    refiNet,
    refiYear,
    leveredIrrPct: irr("available"),
  };
  const partnerCashFlows = Array.from(
    { length: periods.length / frequency + 1 },
    (_, year) => {
      const slice = year
        ? rows.slice((year - 1) * frequency + 1, year * frequency + 1)
        : [rows[0]];
      return {
        year,
        lp: slice.reduce((s, r) => s + r.lp, 0),
        gp: slice.reduce((s, r) => s + r.gp, 0),
      };
    },
  );
  return {
    partnership,
    tiers,
    partnerCashFlows,
    lpEquity,
    gpEquity,
    totalEquity: lpEquity + gpEquity,
    lpDistributions,
    gpDistributions,
    totalDistributions: lpDistributions + gpDistributions,
    gpPromoteDollars: Math.max(
      0,
      gpDistributions - (lpDistributions + gpDistributions) * (1 - share),
    ),
    lpIrrPct: irr("lp"),
    gpIrrPct: irr("gp"),
    lpEquityMultiple: round(lpDistributions / lpEquity),
    gpEquityMultiple: round(gpDistributions / gpEquity),
  };
}
