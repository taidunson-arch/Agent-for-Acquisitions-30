import type {
  RiskScenario,
  RiskReport,
  RiskOutcomes,
} from "@workspace/api-client-react";
import { usd, pct } from "../lib/fmt";
export const money = (x: number) => usd(x, false);
export const percent = (x: number) => pct(x, 2);
export const defaults = {
  target: 15,
  confidence: 80,
  rent: 7,
  vacancy: 2,
  expenses: 6,
  rate: 100,
  exit: 75,
  seed: 4207,
};
export const fields: [keyof typeof defaults, string, number, number][] = [
  ["target", "Target IRR · %", 0, 60],
  ["confidence", "Required pass · %", 1, 100],
  ["seed", "Random seed", 1, 2147483647],
  ["rent", "Rent · %", 0, 40],
  ["vacancy", "Vacancy · pp", 0, 20],
  ["expenses", "Expenses · %", 0, 50],
  ["rate", "Loan rate · bps", 0, 600],
  ["exit", "Exit cap · bps", 0, 400],
];
export const levels = ["P05", "P25", "P50", "P75", "P95"];
export const methodology = [
  "Each trial draws persistent, correlated normal shocks around saved underwriting. Inputs are illustrative standard deviations, not fitted forecasts. Rent and expense shocks scale levels, not growth. Vacancy moves in percentage points, rates and exit caps in basis points. Rates, rents, operating costs and sale values cannot go below zero. Vacancy is bounded at 0–100%, and exit caps at 3%.",
  "A shared national factor and a market factor link deals. Stress = 0.50 national + 0.60 market + √0.39 property. Rent loads −0.80 on stress, vacancy +0.80, expenses +0.60. Rates load +0.80 on the national factor; exit caps load +0.60 on stress and +0.50 on rates. Independent residuals complete each variance. Same-market deals share the market factor; distinct markets still share national conditions.",
  "The model uses saved rent schedules and expenses, not marked-up broker data. Each price re-sizes the acquisition loan under baseline constraints, then shocks the interest rate for the entire hold without changing principal at closing. Enter zero rate volatility for locked debt. No refinancing, alternative capital stack, promotes or tax effects. Negative periods are cash calls.",
  "Loss means nominal net cash flows including acquisition equity, ongoing cash calls and sale proceeds are negative. Target attainment means nonnegative NPV at the target IRR. This test also covers nonconventional cash flows; ambiguous or unbracketed IRRs are excluded from IRR percentiles only. Coverage fails if any financed year falls below 1.00× NOI / scheduled debt service, excluding payoff.",
  "Portfolio outcomes pool all selected deals at ask from a common start with monthly or year-end cash flows and no reinvestment. A coverage breach in any deal counts. Offers are solved individually, never as a simultaneous portfolio guarantee. Each must preserve capital, meet the higher of target and underwriting IRR hurdles, and cover debt in the same trial. The deterministic ceiling remains binding.",
  "The pass rate is an empirical share, not a statistical confidence interval. At 10,000 independent trials, sampling error can be about ±1 percentage point at 95% confidence, before model uncertainty. Change the seed to test stability. Whole-dollar boundaries are computational, not valuation precision.",
];
export function distribution(o: RiskOutcomes) {
  return [
    [
      "Levered IRR",
      ...levels.map((_, i) => (o.irr.length ? percent(o.irr[i]) : "—")),
    ],
    ["Net profit", ...o.profit.map(money)],
    ["Target NPV", ...o.npv.map(money)],
  ];
}
function summary(o: RiskOutcomes) {
  return [
    `Initial equity ${money(o.equity)} | Capital loss ${percent(o.loss)} | Target met ${percent(o.hit)} | DSCR breach ${percent(o.breach)} | Joint pass ${percent(o.joint)}`,
    `Mean loss across all trials ${money(o.meanLoss)} | Mean loss in worst 5% ${money(o.tailLoss)}`,
    levels.join(" | "),
    ...distribution(o).map((row) => row.join(" | ")),
    `IRR trials excluded: ${o.missingIrr}`,
  ];
}
export function brief(r: RiskReport, s: RiskScenario) {
  return [
    "ACQ / 4.0    INVESTMENT COMMITTEE — MONTE CARLO RISK",
    `${r.generated} | ${r.trials} trials | Illustrative assumptions`,
    ...fields.map(
      ([k, label], i) => `${label}${i >= 3 ? " (std dev)" : ""}: ${s[k]}`,
    ),
    "",
    "SELECTED PORTFOLIO AT ASK",
    ...summary(r.portfolio),
    ...r.deals.flatMap((d) => [
      "",
      `${d.name} · ${d.market} · ${d.box} · ${d.hold} years`,
      `Ask ${money(d.ask)} | Underwriting ceiling ${money(d.ceiling)} | Bid hurdle ${percent(d.hurdle)}`,
      d.offer
        ? `Risk bid ${money(d.offer)} | Joint pass ${percent(d.atOffer)} | ${d.nextDollar < 0 ? "Bound by underwriting" : `Next dollar ${percent(d.nextDollar)}`}`
        : "No positive qualifying bid",
      ...summary(d.outcomes),
    ]),
    "",
    "METHOD & LIMITATIONS",
    ...methodology,
  ].join("\n\n");
}
