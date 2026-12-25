import type { DealRow, BuyBoxRow } from "@workspace/db";
import type { OfferTerms, FinancingCase } from "@workspace/api-zod";
import { effectiveRents } from "./monthly";
import {
  calculateIrrPct,
  monthlyPayment,
  projectDcf,
} from "./underwritingEngine";
export function validTerms(t: OfferTerms) {
  return (
    t.price > 0 &&
    t.credit < t.price &&
    t.assumed + t.carry <= t.price &&
    (!t.assumed || t.assumedYears <= t.amortYears)
  );
}
export function compare(
  d: DealRow,
  b: BuyBoxRow,
  t: OfferTerms,
): FinancingCase[] {
  const a = effectiveRents({
    ...d.assumptions,
    askingPrice: t.price,
    ltcPct: Math.min(d.assumptions.ltcPct, b.maxLtcPct),
  });
  const p = projectDcf(a, d.strategy);
  const basis = p.totalDevelopmentCost - t.credit;
  function calc(
    label: string,
    carry: number,
    assumed: number,
    preferred: number,
  ): FinancingCase {
    const warnings: string[] = [];
    const senior = assumed || p.seniorLoan;
    const equity = basis - senior - carry - preferred;
    if (equity <= 0) throw new Error("Financing leaves no common equity");
    if (carry)
      warnings.push("Confirm lien priority and senior lender consent.");
    if (assumed)
      warnings.push("Confirm transfer approval, remaining balance and fees.");
    if (t.credit > p.closingCosts)
      warnings.push(
        "Credit exceeds modeled closing costs. Confirm eligible uses.",
      );
    if (((senior + carry) / basis) * 100 > a.ltcPct)
      warnings.push("Combined leverage exceeds the LTC limit.");
    if (assumed > p.seniorLoan)
      warnings.push("Assumed balance exceeds modeled senior sizing.");
    const flows = [-equity];
    let balance = assumed,
      arrears = 0,
      balloon = 0,
      firstCash = 0,
      minDscr = Infinity;
    const payment = monthlyPayment(assumed, t.assumedRate, t.amortYears);
    for (const row of p.cashFlows) {
      const exit = row.year === p.holdYears;
      let service = assumed ? 0 : row.debtService,
        principal = assumed ? 0 : row.loanPayoff;
      if (assumed && row.year <= t.assumedYears) {
        for (let m = 0; m < 12; m++) {
          const due = balance * (1 + t.assumedRate / 1200);
          const paid = Math.min(payment, due);
          service += paid;
          balance = due - paid;
        }
        if (exit || row.year === t.assumedYears) {
          principal += balance;
          balance = 0;
        }
      }
      if (row.year <= t.carryYears) service += (carry * t.carryRate) / 100;
      if (row.year === Math.min(t.carryYears, p.holdYears)) principal += carry;
      balloon += principal;
      if (service > 0) minDscr = Math.min(minDscr, row.noi / service);
      const operating = row.noi - service;
      arrears += (preferred * t.prefRate) / 100;
      if (row.year === 1)
        firstCash = operating - Math.min(Math.max(operating, 0), arrears);
      const available = operating + row.exitProceedsNet - principal;
      if (exit) arrears += preferred;
      const distribution = Math.min(arrears, Math.max(0, available));
      arrears -= distribution;
      flows.push(available - distribution);
    }
    const calls = flows.slice(1).reduce((s, x) => s + Math.max(0, -x), 0);
    if (calls > 0.01)
      warnings.push(
        "Additional common capital required. No refinancing assumed.",
      );
    if (arrears > 0.01)
      warnings.push("Preferred capital or coupon not fully recovered.");
    if (minDscr < Math.max(b.minDscr, a.minDscr, a.bidDscr ?? 0))
      warnings.push("Coverage below underwriting minimum.");
    if (
      (carry && t.carryYears < p.holdYears) ||
      (assumed && t.assumedYears < p.holdYears && t.assumedYears < t.amortYears)
    )
      warnings.push("Debt matures before exit. Verify payoff liquidity.");
    const irr = calculateIrrPct(flows);
    if (
      !flows.some((v) => v > 0) ||
      flows.some(
        (v, i) => v < 0 && i > 0 && flows.slice(0, i).some((x) => x > 0),
      ) ||
      Math.abs(flows.reduce((n, v, i) => n + v / (1 + irr / 100) ** i, 0)) >
        equity * 0.01
    )
      warnings.push(
        "IRR unavailable or ambiguous. Review cash calls and multiple.",
      );
    return {
      label,
      senior,
      carry,
      preferred,
      equity,
      minDscr: Number.isFinite(minDscr) ? minDscr : 0,
      irr,
      multiple:
        flows.reduce((s, x) => s + Math.max(0, x), 0) / (equity + calls),
      firstCash,
      balloon,
      calls,
      basis,
      prefShortfall: arrears,
      warnings,
    };
  }
  const cases = [calc("New senior loan", 0, 0, 0)];
  if (t.assumed) cases.push(calc("Assumed loan", 0, t.assumed, 0));
  if (t.carry && (!t.assumed || basis > p.seniorLoan + t.carry))
    cases.push(calc("Seller carry", t.carry, 0, 0));
  if (t.preferred && (!t.assumed || basis > p.seniorLoan + t.preferred))
    cases.push(calc("Preferred equity", 0, 0, t.preferred));
  if ([t.assumed, t.carry, t.preferred].filter(Boolean).length > 1)
    cases.push(calc("Combined terms", t.carry, t.assumed, t.preferred));
  return cases;
}
