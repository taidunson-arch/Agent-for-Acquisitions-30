import type { DealAssumptionsRecord } from "@workspace/db";
import type { CoreDcfOutput } from "./underwritingEngine";

// Cross-foot independently reported cash flows and financing. Annual rows
// round to dollars; ratios are published to two decimal places.
export function financialChecks(
  a: DealAssumptionsRecord,
  core: CoreDcfOutput,
  pricePerUnit: number,
) {
  const rows = core.cashFlows,
    first = rows[0],
    last = rows[rows.length - 1];
  const basis = core.totalEquity + core.seniorLoan;
  const income = first.egi - first.opex - first.capexReserves;
  const plan = a.operatingPlan?.enabled ? a.operatingPlan : undefined;
  const gross = plan
    ? plan.rentRoll.reduce((n, r) => n + r.market * r.count * 12, 0)
    : a.units * a.marketRent * 12;
  const effective =
    gross *
    (1 - (a.vacancyPct + a.concessionsPct) / 100) *
    (1 + a.ancillaryPct / 100);
  const stabilized =
    effective -
    (plan ? first.opex : (effective * a.opexRatioPct) / 100) -
    a.units * a.capexReservePerUnit;
  const check = (
    metric: string,
    reported: number,
    expected: number,
    tolerance: number,
  ) => {
    const diff = Math.abs(reported - expected);
    return {
      metric,
      reportedValue: reported,
      recomputedValue: Math.round(expected * 100) / 100,
      varianceBps: Math.round((diff * 10000) / Math.max(1, Math.abs(expected))),
      passed: Number.isFinite(diff) && diff <= tolerance,
    };
  };
  const ratio = (
    name: string,
    value: number,
    n: number,
    d: number,
    scale = 100,
  ) =>
    check(
      name,
      value,
      d > 0 ? (n * scale) / d : 0,
      d > 0 ? 0.00501 + (scale * (2 + Math.abs(n / d))) / d : 0,
    );
  const net = last.totalLeveredCf + last.loanPayoff - last.cashFlowBeforeTax;
  const proceedsFactor = 1 - a.dispositionCostPct / 100;
  return [
    check("Sources and uses ($)", core.totalDevelopmentCost, basis, 1),
    check(
      "Price / Unit ($)",
      pricePerUnit,
      (basis -
        core.closingCosts -
        core.hardCosts -
        core.softCosts -
        core.contingency) /
        a.units,
      0.5 + 3 / a.units,
    ),
    check("Year 1 NOI ($)", core.year1Noi, income, 2),
    ratio("Going-In Cap (%)", core.goingInCapPct, income, basis),
    ratio("Stabilized YoC (%)", core.stabilizedYocPct, stabilized, basis),
    ratio("Year 1 DSCR (x)", core.year1Dscr, first.noi, first.debtService, 1),
    ratio(
      "Year 1 Debt Yield (%)",
      core.year1DebtYieldPct,
      income,
      core.seniorLoan,
    ),
    ratio(
      "Year 1 CoC (%)",
      core.year1CocPct,
      first.totalLeveredCf,
      core.totalEquity,
    ),
    proceedsFactor > 0
      ? check(
          "Exit Valuation ($)",
          core.exitValuation,
          net / proceedsFactor,
          2 / proceedsFactor,
        )
      : check("Disposition costs (%)", a.dispositionCostPct, 0, 0),
    ...rows.map((r) =>
      check(
        `Year ${r.year} levered cash ($)`,
        r.totalLeveredCf,
        r.egi -
          r.opex -
          r.capexReserves -
          r.debtService +
          r.exitProceedsNet -
          r.loanPayoff,
        3.5,
      ),
    ),
  ];
}
