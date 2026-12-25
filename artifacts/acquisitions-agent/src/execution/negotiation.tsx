import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  compareTerms,
  type OfferTerms,
  type OfferRound,
} from "@workspace/api-client-react";
import { Btn } from "../components/ui-kit";
import { pct, mult, usd } from "../lib/fmt";
import {
  type Props,
  Numeric,
  today,
  direction,
  money,
  termsIssue,
} from "./common";
export function Negotiation({ file, deal, set }: Props) {
  const { plan } = file,
    t = plan.terms,
    m = deal.report.metrics;
  const patch = (terms: OfferTerms) =>
    set({ ...file, plan: { ...plan, terms } });
  const [side, choose] = useState<OfferRound["side"]>("Buyer"),
    [note, write] = useState(""),
    [date, when] = useState(today);
  const { limit, last, offer, message } = direction({ file, deal });
  const issue = termsIssue(t);
  const q = useQuery({
    queryKey: ["terms", deal.id, file.revision, t],
    queryFn: ({ signal }) => compareTerms(deal.id, t, { signal }),
    enabled: !issue,
    retry: false,
    staleTime: 60000,
  });
  const field = (key: keyof OfferTerms, label: string) => (
    <Numeric
      label={label}
      value={t[key]}
      onChange={(n) => patch({ ...t, [key]: n })}
    />
  );
  return (
    <div className="space-y-4">
      <div className="grid lg:grid-cols-[1.3fr_1fr] gap-4">
        <section className="panel p-4 space-y-4">
          <h2 className="font-display text-xl">Offer worksheet</h2>
          <div className="grid grid-cols-2 gap-3">
            {field("price", "Purchase price · $")}
            {field("credit", "Seller credit · $")}
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["Open", m.openingOffer],
                ["Target", m.targetOffer],
                ["Counter", offer],
                ["Ask", deal.assumptions.askingPrice],
              ] as const
            ).map(([label, price]) => (
              <Btn
                key={label}
                variant="line"
                disabled={!price || !Number.isFinite(price)}
                onClick={() => patch({ ...t, price })}
              >
                {label} {usd(price)}
              </Btn>
            ))}
          </div>
          <p className="text-sm font-semibold">{issue || message}</p>
          <p className="text-xs leading-relaxed">
            {last ? `Last seller round: ${money(last.terms.price)}. ` : ""}
            Counter uses the lowest of target, current price and last seller
            price. Walk away above {money(limit)} (lower of ask and ceiling).
            Credits reduce funding, never the bid test.
          </p>
        </section>
        <section className="panel p-4 space-y-3">
          <h2 className="font-display text-xl">
            Negotiation log · {plan.rounds.length}
          </h2>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Party"
              className="field !w-auto"
              value={side}
              onChange={(e) => choose(e.target.value as OfferRound["side"])}
            >
              <option>Buyer</option>
              <option>Seller</option>
            </select>
            <input
              aria-label="Offer date"
              type="date"
              value={date}
              onChange={(e) => when(e.target.value)}
              className="field !w-auto"
            />
          </div>
          <input
            className="field w-full"
            maxLength={1500}
            placeholder="Concessions or response (optional)"
            aria-label="Round note"
            value={note}
            onChange={(e) => write(e.target.value)}
          />
          <Btn
            disabled={!!issue || !date}
            onClick={() => {
              set({
                ...file,
                plan: {
                  ...plan,
                  rounds: [...plan.rounds, { side, date, note, terms: t }],
                },
              });
              write("");
            }}
          >
            Log current terms
          </Btn>
          <div className="max-h-44 overflow-auto">
            {[...plan.rounds].reverse().map((r, i) => (
              <div key={i} className="text-xs border-t border-border py-2">
                <b>
                  {r.side} · {money(r.terms.price)}
                </b>{" "}
                · {r.date} · Credit {money(r.terms.credit)}{" "}
                <button className="underline" onClick={() => patch(r.terms)}>
                  Load
                </button>
                <p className="break-words">{r.note}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
      <section className="panel">
        <div className="schedule-bar p-3 font-mono text-xs uppercase tracking-wider">
          Financing alternatives · annual comparison
        </div>
        <div className="p-4 space-y-4">
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <b>Seller carry</b>
              {field("carry", "Interest-only note · $")}
              {field("carryRate", "Annual interest %")}
              {field("carryYears", "Maturity · years")}
            </div>
            <div className="space-y-2">
              <b>Assumable loan</b>
              {field("assumed", "Balance replacing senior loan · $")}
              {field("assumedRate", "Annual interest %")}
              <div className="grid grid-cols-2 gap-2">
                {field("assumedYears", "Term · years")}
                {field("amortYears", "Amort. · years")}
              </div>
            </div>
            <div className="space-y-2">
              <b>Preferred equity</b>
              {field("preferred", "Contribution · $")}
              {field("prefRate", "Annual simple coupon %")}
              <p className="text-xs text-muted-foreground">
                Unpaid coupon accrues without compounding. Principal returns at
                sale after debt and before common equity.
              </p>
            </div>
          </div>
          {issue ? (
            <p role="alert">{issue}</p>
          ) : q.isError ? (
            <p role="alert" className="text-signal">
              {(q.error as any)?.data?.error ||
                "Comparison unavailable. Check terms and retry."}{" "}
              <button className="underline" onClick={() => q.refetch()}>
                Retry
              </button>
            </p>
          ) : !q.data ? (
            <p>Calculating financing…</p>
          ) : (
            <>
              <div className="overflow-auto">
                <table className="dt w-full whitespace-nowrap">
                  <thead>
                    <tr>
                      {[
                        "Structure",
                        "Senior",
                        "Common cash",
                        "Yr 1 cash¹",
                        "Min DSCR",
                        "IRR",
                        "Multiple",
                        "Extra calls",
                        "Payoffs",
                      ].map((x) => (
                        <th key={x}>{x}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {q.data.cases.map((x) => (
                      <tr key={x.label}>
                        <td>{x.label}</td>
                        <td>{money(x.senior)}</td>
                        <td>{money(x.equity)}</td>
                        <td>{money(x.firstCash)}</td>
                        <td>{x.senior + x.carry ? mult(x.minDscr) : "Cash"}</td>
                        <td>
                          {x.warnings.some((w) => w.startsWith("IRR"))
                            ? "—"
                            : pct(x.irr, 2)}
                        </td>
                        <td>{mult(x.multiple)}</td>
                        <td>{money(x.calls)}</td>
                        <td>{money(x.balloon)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {q.data.cases.map(
                (x) =>
                  x.warnings.length > 0 && (
                    <p key={x.label} className="text-xs">
                      <b>{x.label}:</b> {x.warnings.join(" ")}{" "}
                      {x.prefShortfall > 0.01 &&
                        `Shortfall ${money(x.prefShortfall)}`}
                    </p>
                  ),
              )}
            </>
          )}
          <p className="text-xs leading-relaxed text-muted-foreground">
            Enter nonzero amounts to compare with a newly sized loan. Combined
            terms use the assumed loan instead of new senior debt. All cases
            include the same credit. ¹Operating cash after coupon, before
            balloons. Payoffs include principal at maturity or sale. Annual
            common returns include cash calls, exclude refinancing, transfer
            fees and partner promotes. Illustrative only.
          </p>
        </div>
      </section>
    </div>
  );
}
