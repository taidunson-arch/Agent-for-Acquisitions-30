import type {
  BuyBox,
  DealAssumptions,
  UnderwritingReport,
} from "@workspace/api-client-react";
import { Calculator, ChevronDown } from "lucide-react";
import { Btn } from "./ui-kit";

const money = (v: number) => `$${v.toLocaleString("en-US")}`;
const inputs = [
  ["bidIrrPct", "Levered IRR %", 200],
  ["bidMultiple", "Equity multiple ×", 100],
  ["bidDscr", "Min DSCR ×", 100],
  ["bidDebtYieldPct", "Debt yield %", 100],
] as const;
export function BidCalculator({
  report,
  box,
  values,
  change,
  solve,
  save,
  reset,
  dirty,
  preview,
  busy,
}: {
  report: UnderwritingReport;
  box?: BuyBox;
  values: DealAssumptions;
  change: (a: DealAssumptions) => void;
  solve: () => void;
  save: () => void;
  reset: () => void;
  dirty: boolean;
  preview: boolean;
  busy: boolean;
}) {
  const bid = report.bidAnalysis;
  const m = report.metrics;
  const floors = [
    box?.minLeveredIrrPct ?? 0,
    box?.minEquityMultiple ?? 1,
    Math.max(box?.minDscr ?? 0, values.minDscr),
    values.minDebtYieldPct,
  ];
  const stale = dirty && !preview;
  return (
    <details open className="panel mb-4 group" data-testid="bid-calculator">
      <summary className="cursor-pointer list-none flex flex-wrap items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <Calculator size={19} className="text-signal" />
        <span className="font-mono text-xs uppercase tracking-wider font-semibold">
          Maximum allowable offer
        </span>
        <strong className="num text-xl" data-testid="max-bid">
          {stale
            ? "Recalculate"
            : m.ceilingOffer
              ? money(m.ceilingOffer)
              : "No bid"}
        </strong>
        {!stale && (
          <span className="text-sm text-muted-foreground">
            {m.ceilingOffer ? `Limited by ${bid.binding}` : bid.reason}
          </span>
        )}
        <span className="ml-auto flex items-center gap-2 font-mono uppercase text-[11px] text-signal tracking-wider">
          {preview ? "Unsaved · " : ""}Bid calculator{" "}
          <ChevronDown size={16} className="group-open:rotate-180" />
        </span>
      </summary>
      <div className="border-t border-border p-4 grid xl:grid-cols-[minmax(275px,1fr)_2fr] gap-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            solve();
          }}
        >
          <div className="eyebrow mb-2">Investment minimums</div>
          <div className="grid grid-cols-2 gap-3">
            {inputs.map(([k, label, max], i) => (
              <label key={k} className="text-xs">
                {label}
                <input
                  className="field num mt-1"
                  type="number"
                  step="any"
                  disabled={busy}
                  min={k === "bidMultiple" ? 1 : 0}
                  max={max}
                  placeholder={String(floors[i])}
                  value={values[k] ?? ""}
                  data-testid={"input-" + k}
                  onChange={(e) => {
                    const next = { ...values };
                    if (e.target.value === "") delete next[k];
                    else next[k] = Number(e.target.value);
                    change(next);
                  }}
                />
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground my-3 leading-relaxed">
            Blank uses the buy box or loan terms. Stricter minimums win. These
            inputs do not resize the lender’s commitment.
          </p>
          <div className="flex gap-2 flex-wrap">
            <Btn disabled={busy} type="submit" data-testid="solve-bid">
              {busy ? "Working…" : "Calculate"}
            </Btn>
            <Btn
              type="button"
              variant="line"
              disabled={!dirty || !preview || busy}
              onClick={save}
            >
              Save deal
            </Btn>
            <Btn
              type="button"
              variant="ghost"
              disabled={(!dirty && !preview) || busy}
              onClick={reset}
            >
              Reset
            </Btn>
          </div>
          {dirty && (
            <p className="text-xs mt-2">
              Save applies all modified assumptions to this deal.
            </p>
          )}
        </form>
        <div className="min-w-0" aria-live="polite">
          {stale ? (
            <p className="text-sm border-l-2 border-gold pl-3">
              Assumptions changed. Calculate to test the new bid. The rest of
              the page shows the saved deal.
            </p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right whitespace-nowrap max-sm:block">
                  <thead className="max-sm:sr-only">
                    <tr className="eyebrow">
                      <th className="text-left py-2">Constraint</th>
                      <th>Minimum</th>
                      <th>Price limit</th>
                      <th>At max bid</th>
                    </tr>
                  </thead>
                  <tbody className="max-sm:block">
                    {bid.gates.map((g) => (
                      <tr
                        key={g.name}
                        className={
                          "border-t border-border max-sm:grid max-sm:grid-cols-2 max-sm:items-center max-sm:py-2 max-sm:gap-y-1 " +
                          (g.limit === m.ceilingOffer
                            ? "bg-gold/15 font-semibold"
                            : "")
                        }
                      >
                        <td className="text-left sm:py-2 sm:pr-4">
                          {g.name}
                          {g.year ? ` · Y${g.year}` : ""}
                        </td>
                        <td className="num pl-2 max-sm:text-xs">
                          <span className="sm:hidden">Min </span>
                          {g.threshold}
                          {g.unit}
                        </td>
                        <td className="num sm:pl-3 max-sm:text-left max-sm:text-xs">
                          <span className="sm:hidden">Limit: </span>
                          {g.limit === null
                            ? "Not binding"
                            : g.limit
                              ? money(g.limit)
                              : "No bid"}
                        </td>
                        <td className="num sm:pl-3 max-sm:text-xs">
                          <span className="sm:hidden">At bid: </span>
                          {g.atBid === null ? "—" : `${g.atBid}${g.unit}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-sm mt-3 font-medium">
                {m.ceilingOffer
                  ? `At maximum: ${money(bid.loan)} loan · ${money(bid.equity)} initial equity · ${bid.maxLtcPct}% LTC cap`
                  : bid.reason}
              </p>
              <p className="text-xs mt-2 leading-relaxed text-muted-foreground">
                Each limit uses the same financing rules. The lowest limit wins.
                Coverage and debt yield use the weakest year of the hold. A
                capped loan may never breach a credit minimum.
              </p>
              <p className="text-xs mt-1 text-muted-foreground">
                Target: 95% of the ceiling, capped at ask. Opening: 93% of
                target. Neither sets the ceiling.
              </p>
            </>
          )}
        </div>
      </div>
    </details>
  );
}
