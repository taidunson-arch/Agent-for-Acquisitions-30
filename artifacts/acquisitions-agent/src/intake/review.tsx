import { markPortfolioChanged } from "@/lib/refresh";
import { prospectFromUrl } from "@/lib/market";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import {
  type BrokerExtract,
  type DealDetail,
  useCommitBrokerPackage,
  getGetDealQueryKey,
  getListDealsQueryKey,
  getGetPortfolioSummaryQueryKey,
} from "@workspace/api-client-react";
import { Btn } from "@/components/ui-kit";
import { monthlyIssue } from "@/components/monthly-plan";
import { partnershipIssue } from "@/components/partnership";
import { DEFAULT_ASSUMPTIONS } from "@/components/new-deal-dialog";
import {
  ASSET_LABEL,
  ASSETS,
  STRATEGIES,
  STRATEGY_LABEL,
  usd,
} from "@/lib/fmt";
import { prepare, fields, finalAssumptions, type Field } from "./draft";
import { names } from "./files";

export function Review({
  docs,
  existing,
  back,
}: {
  docs: BrokerExtract[];
  existing?: DealDetail;
  back: () => void;
}) {
  const [draft, set] = useState(() => {
    const draft = prepare(docs, DEFAULT_ASSUMPTIONS, existing);
    const lead = !existing ? prospectFromUrl() : undefined;
    if (lead) {
      draft.deal.dealName ||= lead.name;
      draft.deal.address ||= lead.address;
      draft.deal.market ||= lead.market;
      draft.requests.unshift(
        `P1 · Confirm the broker package matches ${lead.name}, ${lead.address} (HUD ${lead.id}) and verify ownership and availability.`,
      );
      draft.deal.notes = `Prospect reference: HUD ${lead.id}. Verify property identity and availability.`;
    }
    return draft;
  });
  const [omit, exclude] = useState<string[]>([]),
    [confirmed, confirm] = useState(false);
  const save = useCommitBrokerPackage(),
    qc = useQueryClient(),
    [, nav] = useLocation();
  const { deal, leases, costs, origin } = draft;
  const a = deal.assumptions;
  const selected = draft.requests.filter((x) => !omit.includes(x));
  const model = finalAssumptions(draft);
  const repeated =
    draft.useLeases &&
    new Set(leases.map((x) => x.label.trim().toLowerCase())).size !==
      leases.length;
  const issue = repeated
    ? "Resolve duplicate unit labels before applying the rent roll."
    : !deal.dealName.trim() || !deal.address.trim() || !deal.market.trim()
      ? "Enter the property name, address and market."
      : !(
            a.askingPrice > 0 &&
            a.totalSqft > 0 &&
            a.units > 0 &&
            Number.isInteger(a.units) &&
            a.currentRent >= 0 &&
            a.marketRent > 0 &&
            a.hardCosts >= 0 &&
            a.exitCapPct >= 3 &&
            a.ratePct >= 0 &&
            a.ltcPct >= 0 &&
            a.ltcPct < 100 &&
            a.holdYears >= 3 &&
            a.holdYears <= 10 &&
            Number.isInteger(a.holdYears) &&
            a.vacancyPct >= 0 &&
            a.vacancyPct + a.concessionsPct <= 100 &&
            a.opexRatioPct >= 0 &&
            a.opexRatioPct <= 100
          )
        ? "Check pricing, area, unit count, underwriting rates and hold (3–10 years)."
        : monthlyIssue(model) || partnershipIssue(model);
  function change(patch: Partial<typeof draft>) {
    confirm(false);
    set({ ...draft, ...patch });
  }
  function submit() {
    if (!confirmed || issue || save.isPending) return;
    save.mutate(
      {
        data: {
          deal: { ...deal, assumptions: model },
          documents: docs,
          requests: selected,
          existingId: existing?.id,
          expectedUpdate: existing?.updatedAt,
        },
      },
      {
        onSuccess: (d) => {
          qc.setQueryData(getGetDealQueryKey(d.id), d);
          markPortfolioChanged(qc); qc.invalidateQueries({ queryKey: getListDealsQueryKey() });
          qc.invalidateQueries({ queryKey: getGetPortfolioSummaryQueryKey() });
          nav(`/deals/${d.id}`);
          window.scrollTo(0, 0);
        },
      },
    );
  }
  function download() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob(
        [
          [
            deal.dealName,
            "Diligence requests",
            "P1 Before pricing · P2 Before LOI · P3 Before closing",
            "",
            ...selected,
          ].join("\n"),
        ],
        { type: "text/plain;charset=utf-8" },
      ),
    );
    link.download = "Broker-requests.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <fieldset disabled={save.isPending} className="space-y-5 min-w-0 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="eyebrow">
          Unsaved draft · {docs.length} sources · {leases.length} rent lines ·{" "}
          {costs.length} expense lines
        </div>
        <Btn variant="line" onClick={back}>
          Edit package
        </Btn>
      </div>
      <div className="panel p-4 space-y-2">
        {docs.map((d) => (
          <details key={d.docType} className="border-b border-border py-2">
            <summary className="cursor-pointer break-words">
              <b>{names[d.docType]}</b> · {d.fileName} ·{" "}
              {d.parsedByAi ? "AI extract" : "Table extract"}
            </summary>
            <p className="my-2">{d.summary}</p>
            <div className="grid sm:grid-cols-3 gap-2">
              {Object.entries(d)
                .filter(([k]) => k.startsWith("extracted"))
                .map(([k, v]) => (
                  <span key={k}>
                    {k.slice(9).replace(/([A-Z])/g, " $1")}: {String(v)}
                  </span>
                ))}
            </div>
            {d.redFlags.map((s, i) => (
              <p key={i} className="text-signal">
                {s}
              </p>
            ))}
          </details>
        ))}
      </div>
      <section className="panel p-5 space-y-4">
        <h2 className="font-display text-2xl">Review assumptions</h2>
        <p>
          Rent roll values take priority for units and rents. T-12 takes
          priority for expenses. Sources label the initial proposal, not manual
          edits.{" "}
          {existing
            ? "Current values are shown for comparison."
            : "Confirm default financing and growth assumptions in the workbench before using the bid."}
        </p>
        <div className="grid sm:grid-cols-3 gap-3">
          {(["dealName", "address", "market"] as const).map((k, i) => (
            <label key={k}>
              {["Property", "Address", "Market"][i]}
              <input
                className="field mt-1"
                disabled={!!existing}
                value={deal[k]}
                onChange={(e) =>
                  change({ deal: { ...deal, [k]: e.target.value } })
                }
              />
            </label>
          ))}
          {!existing && (
            <>
              <label>
                Strategy
                <select
                  className="field mt-1"
                  value={deal.strategy}
                  onChange={(e) =>
                    change({
                      deal: {
                        ...deal,
                        strategy: e.target.value as typeof deal.strategy,
                      },
                    })
                  }
                >
                  {STRATEGIES.map((k) => (
                    <option key={k} value={k}>
                      {STRATEGY_LABEL[k]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Asset
                <select
                  className="field mt-1"
                  value={deal.assetType}
                  onChange={(e) =>
                    change({
                      deal: {
                        ...deal,
                        assetType: e.target.value as typeof deal.assetType,
                      },
                    })
                  }
                >
                  {ASSETS.map((k) => (
                    <option key={k} value={k}>
                      {ASSET_LABEL[k]}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-border pt-4">
          {(Object.keys(fields) as Field[]).map((k) => (
            <label key={k} className="text-xs">
              {fields[k]}
              <input
                className="field num my-1"
                type="number"
                step="any"
                value={a[k]}
                onChange={(e) =>
                  change({
                    deal: {
                      ...deal,
                      assumptions: { ...a, [k]: Number(e.target.value) },
                    },
                  })
                }
              />
              <span className="text-muted-foreground">
                {origin[k] ?? (existing ? "Saved" : "Default · verify")}
              </span>
              {existing && a[k] !== existing.assumptions[k] && (
                <button
                  type="button"
                  className="ml-2 underline text-signal"
                  onClick={() =>
                    change({
                      deal: {
                        ...deal,
                        assumptions: { ...a, [k]: existing.assumptions[k] },
                      },
                    })
                  }
                >
                  Restore {existing.assumptions[k]}
                </button>
              )}
            </label>
          ))}
        </div>
      </section>
      <section className="panel p-5 space-y-4">
        <h2 className="font-display text-2xl">Monthly model</h2>
        <p>
          {a.operatingPlan
            ? "The existing schedule is kept unless you select a replacement. Replacing rent rows also replaces renovation budgets and downtime."
            : "Select detail to activate monthly underwriting. Missing schedules use provisional headline averages."}{" "}
          The monthly schedule overrides headline rents and expense ratio.
        </p>
        {leases.length > 0 && (
          <>
            <label className="flex gap-2 items-center font-semibold">
              <input
                type="checkbox"
                checked={draft.useLeases}
                onChange={(e) => change({ useLeases: e.target.checked })}
              />
              {a.operatingPlan ? "Replace" : "Import"} rent roll ·{" "}
              {leases.reduce((n, x) => n + x.count, 0)} units
            </label>
            <p className="text-xs">
              Missing turns are staggered over months 1–12. Blank market rents
              follow the proposed headline rent. Imported turns have no downtime
              or renovation cost until you add them in the workbench.
            </p>
            <div className="overflow-auto max-h-72">
              <table className="min-w-[620px] w-full text-left">
                <thead className="sticky top-0 bg-card">
                  <tr>
                    {[
                      "Unit",
                      "Count",
                      "Current $",
                      "Market $",
                      "Start month",
                      "",
                    ].map((k) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {leases.map((r, i) => (
                    <tr key={i}>
                      {(
                        ["label", "count", "rent", "market", "start"] as const
                      ).map((k) => (
                        <td key={k}>
                          <input
                            className="field"
                            aria-label={`${k} ${i + 1}`}
                            value={k === "market" && !r.market ? "" : r[k]}
                            placeholder={
                              k === "market" ? `Avg ${a.marketRent}` : undefined
                            }
                            maxLength={80}
                            type={k === "label" ? "text" : "number"}
                            onChange={(e) =>
                              change({
                                leases: leases.map((x, j) =>
                                  j === i
                                    ? {
                                        ...x,
                                        [k]:
                                          k === "label"
                                            ? e.target.value
                                            : Number(e.target.value),
                                      }
                                    : x,
                                ),
                              })
                            }
                          />
                        </td>
                      ))}
                      <td>
                        <button
                          disabled={leases.length === 1}
                          className="text-xs underline"
                          onClick={() =>
                            change({ leases: leases.filter((_, j) => i !== j) })
                          }
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {costs.length > 0 && (
          <>
            <label className="flex gap-2 items-center font-semibold">
              <input
                type="checkbox"
                checked={draft.useCosts}
                onChange={(e) => change({ useCosts: e.target.checked })}
              />
              {a.operatingPlan ? "Replace" : "Import"} operating expenses ·{" "}
              {usd(
                costs.reduce((n, x) => n + x.annualCost, 0),
                false,
              )}{" "}
              / year
            </label>
            <div className="max-h-72 overflow-auto">
              <table className="w-full text-left min-w-[480px]">
                <thead className="sticky top-0 bg-card">
                  <tr>
                    <th>Expense</th>
                    <th>T-12</th>
                    <th>Year 1 $</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {costs.map((x, i) => (
                    <tr key={i}>
                      <td>{x.label}</td>
                      <td className="num">{usd(x.trailing!, false)}</td>
                      <td>
                        <input
                          aria-label={x.label}
                          className="field num"
                          type="number"
                          value={x.annualCost}
                          onChange={(e) =>
                            change({
                              costs: costs.map((c, j) =>
                                j === i
                                  ? { ...c, annualCost: Number(e.target.value) }
                                  : c,
                              ),
                            })
                          }
                        />
                      </td>
                      <td>
                        <button
                          className="underline px-2"
                          disabled={costs.length === 1}
                          onClick={() =>
                            change({ costs: costs.filter((_, j) => i !== j) })
                          }
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <p className="eyebrow">
          Result ·{" "}
          {model.operatingPlan?.enabled
            ? "Monthly underwriting"
            : "Annual underwriting"}
        </p>
      </section>
      <section className="panel p-5">
        <div className="flex flex-wrap justify-between gap-3">
          <h2 className="font-display text-2xl">Diligence requests</h2>
          <Btn variant="line" onClick={download} disabled={!selected.length}>
            Download list
          </Btn>
        </div>
        <p className="my-3">
          P1 before pricing · P2 before LOI · P3 before closing. Selected
          requests go to the deal checklist. Nothing is sent to the broker.
        </p>
        {draft.requests.map((x) => (
          <label
            key={x}
            className="flex gap-3 border-t border-border py-2 items-baseline"
          >
            <input
              type="checkbox"
              checked={!omit.includes(x)}
              onChange={(e) => {
                confirm(false);
                exclude(
                  e.target.checked ? omit.filter((v) => v !== x) : [...omit, x],
                );
              }}
            />
            <b className={x.startsWith("P1") ? "text-signal" : "num"}>
              {x.slice(0, 2)}
            </b>
            <span>{x.slice(5)}</span>
          </label>
        ))}
      </section>
      <div className="panel p-5 space-y-3">
        <label className="flex gap-3 items-start">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => confirm(e.target.checked)}
          />
          I reviewed the proposed assumptions and selected schedules. Save the
          extracts and {selected.length} requests{" "}
          {existing ? "to this deal" : "with the new deal"}.
        </label>
        {issue && (
          <p role="alert" className="text-signal">
            {issue}
          </p>
        )}
        {save.isError && (
          <p role="alert" className="text-signal">
            {(save.error as any)?.data?.error ||
              "Could not save. Check your connection and the pipeline before retrying."}
          </p>
        )}
        <Btn
          variant="signal"
          disabled={!confirmed || !!issue || save.isPending}
          onClick={submit}
        >
          {save.isPending
            ? "Saving…"
            : existing
              ? "Apply & underwrite"
              : "Create & underwrite"}
        </Btn>
      </div>
    </fieldset>
  );
}
