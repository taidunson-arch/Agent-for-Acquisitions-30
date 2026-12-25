import { useState } from "react";
import { CalendarRange, ChevronDown, Trash2 } from "lucide-react";
import type {
  DealAssumptions,
  MonthlyFlow,
  OperatingPlan,
} from "@workspace/api-client-react";
import { Btn } from "./ui-kit";

const money = (v: number) =>
  v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
const fields = [
  ["count", "Units"],
  ["rent", "In-place $"],
  ["market", "Market $"],
  ["start", "Start mo."],
  ["pace", "Starts/mo."],
  ["downtime", "Offline mo."],
  ["budget", "Cost/unit $"],
] as const;
function seed(a: DealAssumptions): OperatingPlan {
  const expense =
    (a.units *
      a.currentRent *
      12 *
      (1 - (a.vacancyPct + a.concessionsPct) / 100) *
      (1 + a.ancillaryPct / 100) *
      a.opexRatioPct) /
    100;
  return {
    enabled: true,
    rentRoll: [
      {
        label: "All units",
        count: a.units,
        rent: a.currentRent,
        market: a.marketRent,
        start: 13,
        pace: Math.ceil(a.units / 12),
        downtime: 0,
        budget: 0,
      },
    ],
    expenses: [
      {
        label: "Unallocated operating costs",
        annualCost: Math.max(0, Math.round(expense)),
        growthPct: a.opexGrowthPct,
      },
    ],
  };
}
export function monthlyIssue(a: DealAssumptions) {
  const p = a.operatingPlan;
  if (!p) return "";
  const integer = (x: number, min = 1) => Number.isInteger(x) && x >= min;
  if (
    p.rentRoll.some(
      (r) =>
        !r.label.trim() ||
        !integer(r.count) ||
        !integer(r.start) ||
        !integer(r.pace) ||
        !integer(r.downtime, 0) ||
        r.budget < 0 ||
        r.market <= 0 ||
        r.rent < 0,
    )
  )
    return "Check unit labels, nonnegative costs and rents, positive market rents, and whole unit and month counts.";
  if (
    p.expenses.some(
      (e) =>
        !e.label.trim() ||
        e.annualCost < 0 ||
        (e.trailing ?? 0) < 0 ||
        (e.broker ?? 0) < 0 ||
        (e.reset ?? 0) < 0 ||
        e.growthPct < -100 ||
        e.growthPct > 100,
    )
  )
    return "Each expense needs a name, nonnegative annual cost and growth between −100% and 100%.";
  if (!p.enabled) return "";
  const n = p.rentRoll.reduce((s, r) => s + r.count, 0);
  if (n !== a.units)
    return `${n} units in roll. Adjust counts to match the ${a.units} property units.`;
  if (!integer(a.holdYears, 3) || a.holdYears > 10)
    return "Use a whole 3–10 year hold.";
  if (
    p.rentRoll.some(
      (r) =>
        r.start + Math.ceil(r.count / r.pace) - 1 + r.downtime >
        a.holdYears * 12,
    )
  )
    return `Complete all turns by month ${a.holdYears * 12}. Change start, pace or offline months.`;
  if (
    !integer(a.ioMonths, 0) ||
    a.amortYears <= 0 ||
    a.ratePct < 0 ||
    a.vacancyPct < 0 ||
    a.concessionsPct < 0 ||
    a.vacancyPct + a.concessionsPct > 100 ||
    a.rentGrowthPct <= -100 ||
    a.opexGrowthPct <= -100 ||
    a.capexReservePerUnit < 0
  )
    return "Check debt terms, vacancy, concessions, reserves and growth.";
  return "";
}
export function MonthlyPlan({
  a,
  change,
  dirty,
  busy,
  preview,
  save,
  reset,
  run,
  flows,
}: {
  a: DealAssumptions;
  change: (a: DealAssumptions) => void;
  dirty: boolean;
  busy: boolean;
  preview: boolean;
  save: () => void;
  reset: () => void;
  run: () => void;
  flows?: MonthlyFlow[];
}) {
  const p = a.operatingPlan ?? seed(a),
    enabled = !!a.operatingPlan?.enabled;
  const [open, setOpen] = useState(
    enabled || new URLSearchParams(location.search).get("model") === "monthly",
  );
  const update = (patch: Partial<OperatingPlan>) =>
    change({ ...a, operatingPlan: { ...p, ...patch } });
  const rr = p.rentRoll,
    ex = p.expenses;
  const count = rr.reduce((s, r) => s + r.count, 0),
    budget = rr.reduce((s, r) => s + r.count * r.budget, 0),
    expenses = ex.reduce((s, e) => s + e.annualCost, 0);
  const issue = monthlyIssue(a);
  return (
    <section className="panel mb-4" id="monthly-plan">
      <button
        type="button"
        className="w-full flex flex-wrap gap-3 items-center text-left px-4 py-3"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <CalendarRange size={19} className="text-signal" />
        <strong className="font-mono uppercase tracking-wider text-xs">
          Monthly underwriting
        </strong>
        <span className="text-sm text-muted-foreground">
          {enabled
            ? `${count} units · ${a.holdYears * 12} months`
            : "Rent roll, renovations & expenses"}
        </span>
        <span className="eyebrow ml-auto">
          {enabled ? (dirty ? "Draft" : "Active") : "Annual model"}
        </span>
        <ChevronDown size={16} className={open ? "rotate-180" : ""} />
      </button>
      {open && (
        <div className="border-t border-border p-4 space-y-4">
          <div className="flex items-center flex-wrap gap-3">
            <Btn
              disabled={busy || (!!issue && enabled)}
              variant={enabled ? "line" : "ink"}
              onClick={() => update({ enabled: !enabled })}
            >
              {enabled
                ? "Use annual model"
                : a.operatingPlan
                  ? "Resume monthly plan"
                  : "Start monthly plan"}
            </Btn>
            <p className="text-sm flex-1 min-w-[200px]">
              {enabled
                ? "This schedule replaces the average rent, lease-up and expense ratio assumptions. Switching back keeps the rows."
                : "Annual underwriting stays active until you save a monthly plan. New plans start with estimated averages, not imported leases."}
            </p>
          </div>
          {enabled && (
            <fieldset disabled={busy} className="min-w-0 space-y-5">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 border-y border-border py-3">
                {[
                  ["Units scheduled", `${count} / ${a.units}`],
                  [
                    "Monthly market rent",
                    money(rr.reduce((s, r) => s + r.count * r.market, 0)),
                  ],
                  ["Unit improvements", money(budget)],
                  ["Year 1 expenses", money(expenses)],
                ].map(([k, v]) => (
                  <div key={k}>
                    <div className="eyebrow">{k}</div>
                    <div className="num text-lg">{v}</div>
                  </div>
                ))}
              </div>
              <div>
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <strong>Rent roll & renovation schedule</strong>
                  <Btn
                    variant="line"
                    disabled={rr.length >= 2000}
                    onClick={() =>
                      update({
                        rentRoll: [
                          ...rr,
                          {
                            ...rr[rr.length - 1],
                            label: `Group ${rr.length + 1}`,
                            count: Math.max(1, a.units - count),
                          },
                        ],
                      })
                    }
                  >
                    + Add unit or group
                  </Btn>
                </div>
                <p className="text-sm mt-2">
                  Use one row per lease or unit type. In-place rent holds until
                  the scheduled turn. Enter zero rent for a vacant unit. Starts
                  are monthly batches; rent resets to market after downtime.
                  Start is the first month after lease expiry. For renewals, use
                  a separate row with zero downtime, no turn cost and the
                  renewal rent as market.
                </p>
                <div className="max-h-96 overflow-auto mt-3">
                  <table className="w-full min-w-[850px] text-sm">
                    <thead className="sticky top-0 bg-card text-left">
                      <tr>
                        {[
                          "Unit / type",
                          ...fields.map((f) => f[1]),
                          "Ready by",
                          "",
                        ].map((k) => (
                          <th className="text-xs py-2 font-medium" key={k}>
                            {k}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rr.map((r, i) => {
                        const edit = (patch: Partial<typeof r>) =>
                          update({
                            rentRoll: rr.map((x, j) =>
                              j === i ? { ...x, ...patch } : x,
                            ),
                          });
                        return (
                          <tr key={i} className="border-t border-border">
                            <td className="pr-2 py-2 w-[17%]">
                              <input
                                className="field"
                                maxLength={80}
                                aria-label={`Unit name ${i + 1}`}
                                value={r.label}
                                onChange={(e) =>
                                  edit({ label: e.target.value })
                                }
                              />
                            </td>
                            {fields.map(([k, l]) => (
                              <td key={k} className="pr-2 w-[10%]">
                                <input
                                  aria-label={`${l} ${i + 1}`}
                                  className="field num !text-xs"
                                  type="number"
                                  step="any"
                                  value={r[k]}
                                  onChange={(e) =>
                                    edit({ [k]: Number(e.target.value) })
                                  }
                                />
                              </td>
                            ))}
                            <td className="num text-xs">
                              {r.pace > 0
                                ? `M${r.start + Math.ceil(r.count / r.pace) - 1 + r.downtime}`
                                : "—"}
                            </td>
                            <td>
                              <button
                                className="p-2 disabled:opacity-25"
                                aria-label={`Remove group ${i + 1}`}
                                disabled={rr.length === 1}
                                onClick={() =>
                                  update({
                                    rentRoll: rr.filter((_, j) => j !== i),
                                  })
                                }
                              >
                                <Trash2 size={15} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  Market rents step up each year. Vacancy and concessions apply
                  only to online rent. Costs are drawn at turn start from funds
                  set aside at closing.
                </p>
                <label className="flex flex-wrap gap-3 items-center mt-3 text-sm">
                  Other hard costs $
                  <input
                    className="field num !w-36"
                    type="number"
                    value={a.hardCosts}
                    onChange={(e) =>
                      change({ ...a, hardCosts: Number(e.target.value) })
                    }
                  />
                  <b>Total hard costs: {money(a.hardCosts + budget)}</b>
                </label>
                <p className="text-xs text-signal mt-1">
                  Remove any renovation dollars already in other hard costs to
                  avoid double counting. Soft costs and contingency apply to
                  both.
                </p>
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <strong>Operating expenses</strong>
                  <Btn
                    variant="line"
                    disabled={ex.length >= 100}
                    onClick={() =>
                      update({
                        expenses: [
                          ...ex,
                          {
                            label: "New expense",
                            annualCost: 0,
                            growthPct: a.opexGrowthPct,
                          },
                        ],
                      })
                    }
                  >
                    + Add expense
                  </Btn>
                </div>
                <p className="text-sm my-2">
                  Replace the starting estimate as you itemize taxes, insurance,
                  payroll, utilities, repairs and management. Annual costs are
                  spread evenly across months. T-12 and broker figures are for
                  comparison only. Use an optional year 2 reset for reassessed
                  taxes; growth resumes in year 3. Reserves stay separate.
                </p>
                <div className="overflow-auto max-h-80">
                  <table className="w-full min-w-[840px] text-sm text-left">
                    <thead>
                      <tr>
                        {[
                          "Category",
                          "T-12 $",
                          "Broker $",
                          "Year 1 $",
                          "Y2 reset $",
                          "Growth %",
                          "Final year $",
                          "",
                        ].map((k) => (
                          <th key={k} className="py-2 text-xs font-medium">
                            {k}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {ex.map((e, i) => (
                        <tr key={i} className="border-t border-border">
                          {(
                            [
                              "label",
                              "trailing",
                              "broker",
                              "annualCost",
                              "reset",
                              "growthPct",
                            ] as const
                          ).map((k) => (
                            <td key={k} className="pr-2 py-1">
                              <input
                                className="field !text-sm"
                                maxLength={80}
                                aria-label={`${k} ${i + 1}`}
                                type={k === "label" ? "text" : "number"}
                                step="any"
                                value={e[k] ?? ""}
                                onChange={(ev) =>
                                  update({
                                    expenses: ex.map((x, j) =>
                                      i === j
                                        ? {
                                            ...x,
                                            [k]:
                                              k === "label"
                                                ? ev.target.value
                                                : ev.target.value === "" &&
                                                    [
                                                      "reset",
                                                      "broker",
                                                      "trailing",
                                                    ].includes(k)
                                                  ? undefined
                                                  : Number(ev.target.value),
                                          }
                                        : x,
                                    ),
                                  })
                                }
                              />
                            </td>
                          ))}
                          <td className="num pr-2">
                            {money(
                              (e.reset ?? e.annualCost) *
                                (1 + e.growthPct / 100) **
                                  (a.holdYears - (e.reset == null ? 1 : 2)),
                            )}
                          </td>
                          <td>
                            <button
                              className="p-2 disabled:opacity-25"
                              aria-label={`Remove expense ${i + 1}`}
                              disabled={ex.length === 1}
                              onClick={() =>
                                update({
                                  expenses: ex.filter((_, j) => j !== i),
                                })
                              }
                            >
                              <Trash2 size={15} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </fieldset>
          )}
          {issue && (
            <p role="alert" className="text-sm text-signal">
              {issue}
            </p>
          )}
          {(dirty || enabled) && (
            <div className="flex items-center flex-wrap gap-2 border-t border-border pt-3">
              <Btn disabled={busy || !!issue} onClick={run}>
                {busy ? "Working…" : "Calculate"}
              </Btn>
              <Btn
                variant="line"
                disabled={busy || !!issue || !dirty}
                onClick={save}
              >
                Save deal
              </Btn>
              <Btn
                variant="ghost"
                disabled={busy || (!dirty && !preview)}
                onClick={reset}
              >
                Reset
              </Btn>
              <span className="text-xs text-muted-foreground">
                {dirty
                  ? preview
                    ? "Preview only · save to update exports"
                    : "Changes not calculated · save applies all assumptions"
                  : "Saved model"}
              </span>
            </div>
          )}
          {enabled && flows && (!dirty || preview) && (
            <MonthlyLedger rows={flows} />
          )}
        </div>
      )}
    </section>
  );
}

export function MonthlyLedger({ rows }: { rows: MonthlyFlow[] }) {
  const [year, setYear] = useState(1);
  const active = Math.min(year, rows.length / 12),
    start = (active - 1) * 12;
  const selected = rows.slice(start, start + 12);
  const keys: [keyof MonthlyFlow, string][] = [
    ["offline", "Offline units"],
    ["vacant", "Vacant units"],
    ["completed", "At market"],
    ["renovation", "Funded draws"],
    ["pgi", "Gross rent"],
    ["vacancy", "Vacancy loss"],
    ["concessions", "Concessions"],
    ["ancillaryIncome", "Ancillary"],
    ["egi", "Effective gross"],
    ["opex", "OpEx"],
    ["capexReserves", "Reserves"],
    ["noi", "NOI"],
    ["interest", "Interest"],
    ["principal", "Principal"],
    ["debtService", "Debt service"],
    ["balance", "End balance"],
    ["exitProceedsNet", "Sale net"],
    ["loanPayoff", "Payoff"],
    ["totalUnleveredCf", "Unlevered CF"],
    ["totalLeveredCf", "Levered CF"],
    ["lp", "LP · partner terms"],
    ["gp", "GP · partner terms"],
  ];
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap gap-3 items-center mb-2">
        <strong>Monthly cash flow</strong>
        <select
          className="field !w-auto"
          aria-label="Cash flow year"
          value={active}
          onChange={(e) => setYear(Number(e.target.value))}
        >
          {Array.from({ length: rows.length / 12 }, (_, i) => (
            <option key={i} value={i + 1}>
              Year {i + 1}
            </option>
          ))}
        </select>
        <span className="text-xs">
          Expenses and debt shown as positive uses. Funded draws are
          informational.
        </span>
      </div>
      <div className="overflow-auto max-h-[420px]">
        <table className="dt w-full whitespace-nowrap">
          <thead className="sticky top-0 bg-card z-10">
            <tr>
              <th>Month</th>
              {selected.map((r) => (
                <th key={r.month}>M{r.month}</th>
              ))}
              <th>Year {active}</th>
            </tr>
          </thead>
          <tbody>
            {keys.map(([k, label]) => {
              const last = [
                "balance",
                "offline",
                "vacant",
                "completed",
              ].includes(k);
              const fmt = (n: number) =>
                k === "offline" || k === "vacant" || k === "completed"
                  ? n
                  : money(n);
              return (
                <tr
                  key={k}
                  className={
                    ["noi", "totalLeveredCf"].includes(k)
                      ? "font-semibold bg-gold/10"
                      : ""
                  }
                >
                  <td className="sticky left-0 bg-card">{label}</td>
                  {selected.map((r) => (
                    <td key={r.month}>{fmt(r[k])}</td>
                  ))}
                  <td>
                    {fmt(
                      last
                        ? selected[11][k]
                        : selected.reduce((s, r) => s + r[k], 0),
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs mt-2 text-muted-foreground">
        Unit counts and loan balance show year-end values. IRRs are annualized
        from monthly flows. Sale uses the next 12 months of NOI.
      </p>
    </div>
  );
}
