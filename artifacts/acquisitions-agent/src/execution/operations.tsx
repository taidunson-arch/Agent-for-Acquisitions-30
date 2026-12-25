import { useState } from "react";
import {
  type Props,
  Numeric,
  today,
  documents,
  brokerText,
  money,
  blockers,
} from "./common";
import { Btn } from "../components/ui-kit";
import type {
  ClosingStep,
  ChecklistItem,
  ActualYear,
} from "@workspace/api-client-react";
const overdue = (s: string | null) => !!s && s < today();
export function Closing({ file, deal, set }: Props) {
  const { plan, checklist } = file;
  const step = (i: number, x: Partial<ClosingStep>) =>
    set({
      ...file,
      plan: {
        ...plan,
        steps: plan.steps.map((v, j) => (i === j ? { ...v, ...x } : v)),
      },
    });
  const update = (i: number, x: Partial<ChecklistItem>) =>
    set({
      ...file,
      checklist: checklist.map((v, j) => (i === j ? { ...v, ...x } : v)),
    });
  const remaining = blockers(file, deal);
  const open = checklist.filter((x) => x.status !== "cleared");
  return (
    <div className="space-y-4">
      <section className="panel p-4 space-y-3">
        <div className="flex flex-wrap justify-between gap-3">
          <div>
            <h2 className="font-display text-xl">Closing calendar</h2>
            <p className="text-sm">
              {remaining.length} unfinished requirements · {open.length}{" "}
              unresolved diligence items ·{" "}
              {open.filter((x) => x.status === "flagged").length} flagged
            </p>
          </div>
          <Numeric
            label="Earnest money · $ (part of price)"
            value={plan.deposit}
            onChange={(deposit) => set({ ...file, plan: { ...plan, deposit } })}
          />
        </div>
        {plan.steps.map((s, i) => {
          const missing =
            s.dependency &&
            !deal.documents.some((d) => d.docType === s.dependency);
          return (
            <div key={i} className="border-t border-border pt-3">
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[1.7fr_1fr_1fr_1.2fr_auto] items-end text-xs">
                <label>
                  Requirement
                  <input
                    className="field w-full"
                    value={s.title}
                    maxLength={250}
                    onChange={(e) => step(i, { title: e.target.value })}
                  />
                </label>
                <label>
                  Owner
                  <input
                    className="field w-full"
                    value={s.owner}
                    maxLength={150}
                    onChange={(e) => step(i, { owner: e.target.value })}
                  />
                </label>
                <label>
                  Due date
                  <input
                    className="field w-full"
                    type="date"
                    value={s.due}
                    onChange={(e) => step(i, { due: e.target.value })}
                  />
                </label>
                <label>
                  Document required
                  <select
                    className="field w-full"
                    value={s.dependency}
                    onChange={(e) => step(i, { dependency: e.target.value })}
                  >
                    <option value="">None</option>
                    {Object.entries(documents).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="pb-2">
                  <input
                    type="checkbox"
                    checked={s.done}
                    disabled={
                      !s.done && (!s.owner.trim() || !s.due || !!missing)
                    }
                    onChange={(e) => step(i, { done: e.target.checked })}
                  />{" "}
                  Done
                </label>
              </div>
              <p className="text-xs text-signal mt-1">
                {missing ? "Missing required document. " : ""}
                {!s.done && overdue(s.due) ? "Overdue. " : ""}
                {s.done && (!s.owner.trim() || !s.due)
                  ? "Owner and date required."
                  : ""}
              </p>
              {i >= 6 && (
                <button
                  className="text-xs underline"
                  onClick={() => {
                    if (confirm("Remove this custom requirement on save?"))
                      set({
                        ...file,
                        plan: {
                          ...plan,
                          steps: plan.steps.filter((_, j) => j !== i),
                        },
                      });
                  }}
                >
                  Remove
                </button>
              )}
            </div>
          );
        })}
        <Btn
          variant="line"
          onClick={() =>
            set({
              ...file,
              plan: {
                ...plan,
                steps: [
                  ...plan.steps,
                  {
                    title: "",
                    owner: "",
                    due: "",
                    done: false,
                    dependency: "",
                  },
                ],
              },
            })
          }
        >
          Add requirement
        </Btn>
        <p className="text-xs">
          Assign an owner and date and supply any required document before
          marking done. Verify contract dates independently. This does not
          change deal stage or release funds.
        </p>
      </section>
      <section className="panel p-4 space-y-3">
        <h2 className="font-display text-xl">Shared diligence checklist</h2>
        {!checklist.length && <p>Add tasks in the deal’s Diligence tab.</p>}
        {checklist.map((x, i) => (
          <div className="border-t border-border pt-3 space-y-2" key={x.id}>
            <p className="text-sm font-semibold">
              {x.title}{" "}
              {x.status !== "cleared" && overdue(x.dueDate) && (
                <span className="text-signal"> · Overdue</span>
              )}
            </p>
            <div className="grid sm:grid-cols-3 gap-2 text-xs">
              <label>
                Owner
                <input
                  className="field w-full"
                  value={x.owner}
                  onChange={(e) => update(i, { owner: e.target.value })}
                />
              </label>
              <label>
                Due date
                <input
                  type="date"
                  className="field w-full"
                  value={x.dueDate ?? ""}
                  onChange={(e) =>
                    update(i, { dueDate: e.target.value || null })
                  }
                />
              </label>
              <label>
                Status
                <select
                  className="field w-full"
                  value={x.status}
                  onChange={(e) =>
                    update(i, {
                      status: e.target.value as ChecklistItem["status"],
                    })
                  }
                >
                  {["open", "in_progress", "flagged", "cleared"].map((s) => (
                    <option key={s} value={s}>
                      {s.replace("_", " ")}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <textarea
              className="field w-full"
              aria-label="Internal notes"
              placeholder="Internal notes"
              value={x.notes ?? ""}
              onChange={(e) => update(i, { notes: e.target.value })}
            />
          </div>
        ))}
      </section>
    </div>
  );
}
export function Broker({ file, deal, set }: Props) {
  const [status, notify] = useState("");
  const { plan } = file;
  const write = (draft: string) => {
    set({ ...file, plan: { ...plan, draft } });
    notify("");
  };
  return (
    <section className="panel p-5 space-y-4">
      <h2 className="font-display text-xl">Broker follow-up</h2>
      <p className="text-sm">
        Choose a draft based on the current worksheet. Review all details,
        especially internal diligence titles, before sharing. Regenerate after
        changing terms. Nothing is sent automatically.
      </p>
      <div className="flex flex-wrap gap-2">
        {["LOI", "Terms", "Diligence", "Closing"].map((k) => (
          <Btn
            key={k}
            variant="line"
            onClick={() => {
              const text = brokerText(file, deal, k);
              if (!text)
                return notify(
                  "Enter valid terms at or below the walk-away price.",
                );
              if (!plan.draft || confirm("Replace your current draft?"))
                write(text);
            }}
          >
            {k} draft
          </Btn>
        ))}
      </div>
      <textarea
        aria-label="Broker draft"
        rows={14}
        maxLength={30000}
        className="field w-full"
        value={plan.draft}
        onChange={(e) => write(e.target.value)}
      />
      <Btn
        disabled={!plan.draft}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(plan.draft);
            notify("Copied for review.");
          } catch {
            notify("Select the draft and copy it manually.");
          }
        }}
      >
        Copy draft
      </Btn>
      <Btn
        variant="line"
        className="ml-2"
        disabled={!plan.draft}
        onClick={() => {
          const el = document.createElement("a");
          el.href = URL.createObjectURL(
            new Blob([plan.draft], { type: "text/plain" }),
          );
          el.download = "ACQ-review-draft.txt";
          el.click();
          setTimeout(() => URL.revokeObjectURL(el.href), 1000);
        }}
      >
        Download draft
      </Btn>
      <p role="status" className="text-sm">
        {status}
      </p>
    </section>
  );
}
export function Actuals({ file, lock, set }: Props & { lock: () => void }) {
  const { baseline, plan } = file;
  const [year, pick] = useState(1);
  const b = baseline[year - 1],
    a = plan.actuals.find((x) => x.year === year);
  function entry(x: ActualYear) {
    set({
      ...file,
      plan: {
        ...plan,
        actuals: [...plan.actuals.filter((y) => y.year !== year), x],
      },
    });
  }
  return (
    <section className="panel p-5 space-y-4">
      <h2 className="font-display text-xl">Actuals vs. underwriting</h2>
      {!b ? (
        <>
          <p className="text-sm">
            Lock the saved deal’s annual DCF before recording operating results.
            This is permanent and does not include the alternative financing
            worksheet. Verify your closing assumptions in the deal first.
          </p>
          <Btn onClick={lock}>Lock saved underwriting</Btn>
        </>
      ) : (
        <>
          <p className="text-sm">
            Baseline fixed {new Date(file.lockedAt).toLocaleDateString()} · full
            operating years after purchase. Excludes sale proceeds.
          </p>
          <select
            className="field !w-auto"
            aria-label="Hold year"
            value={year}
            onChange={(e) => pick(+e.target.value)}
          >
            {baseline.map((x) => (
              <option key={x.year} value={x.year}>
                Year {x.year}
                {plan.actuals.some((y) => y.year === x.year)
                  ? " · recorded"
                  : ""}
              </option>
            ))}
          </select>
          {!a ? (
            <Btn
              onClick={() =>
                entry({
                  year,
                  income: NaN,
                  expenses: NaN,
                  reserves: NaN,
                  service: NaN,
                })
              }
            >
              Enter year {year}
            </Btn>
          ) : (
            <>
              <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
                {(["income", "expenses", "reserves", "service"] as const).map(
                  (k, i) => (
                    <Numeric
                      key={k}
                      label={
                        [
                          "Effective gross income",
                          "Operating expenses",
                          "CapEx reserves",
                          "Debt service",
                        ][i] + " · $"
                      }
                      value={a[k]}
                      onChange={(n) => entry({ ...a, [k]: n })}
                    />
                  ),
                )}
              </div>
              <div className="overflow-auto">
                <table className="dt w-full whitespace-nowrap">
                  <thead>
                    <tr>
                      <th>Annual result</th>
                      <th>Locked</th>
                      <th>Actual</th>
                      <th>Variance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(
                      [
                        ["Effective income", b.egi, a.income],
                        ["Expenses", b.opex, a.expenses],
                        ["Reserves", b.capexReserves, a.reserves],
                        [
                          "NOI after reserves",
                          b.noi,
                          a.income - a.expenses - a.reserves,
                        ],
                        ["Debt service", b.debtService, a.service],
                        [
                          "Cash before tax",
                          b.cashFlowBeforeTax,
                          a.income - a.expenses - a.reserves - a.service,
                        ],
                      ] as const
                    ).map(([k, v, x]) => (
                      <tr key={k}>
                        <td>{k}</td>
                        <td>{money(v)}</td>
                        <td>{money(x)}</td>
                        <td>{money(x - v)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                className="text-xs underline"
                onClick={() => {
                  if (confirm("Remove this year’s actuals on save?"))
                    set({
                      ...file,
                      plan: {
                        ...plan,
                        actuals: plan.actuals.filter((x) => x.year !== year),
                      },
                    });
                }}
              >
                Remove year
              </button>
            </>
          )}
        </>
      )}
    </section>
  );
}
