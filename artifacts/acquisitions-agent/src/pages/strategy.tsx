import { useState } from "react";
import { Link } from "wouter";
import { useQueries, useQuery } from "@tanstack/react-query";
import {
  getGetMarketIntelQueryOptions,
  stressPortfolio,
  type StrategyCandidate as Row,
} from "@workspace/api-client-react";
import { Download, RefreshCw } from "lucide-react";
import { PageHead } from "../components/shell";
import { Btn } from "../components/ui-kit";
import { usd, pct, mult } from "../lib/fmt";
import { cities, marketKey } from "../lib/market";
import {
  allocate,
  brief,
  capital,
  defaults,
  rank,
  scenario,
  sum,
  type Policy,
} from "../strategy/allocate";
import { Star, Watchlist, useWatch } from "../strategy/watch";
const controls: [keyof Policy, string, number, number][] = [
  ["budget", "New equity · $", 0, 1e12],
  ["limit", "Per market · %", 0, 100],
  ["discount", "Ask discount · %", 0, 60],
  ["rate", "Loan + bps", 0, 500],
  ["rent", "Rents − %", 0, 40],
  ["delay", "Delay · mo", 0, 12],
  ["exit", "Exit cap + bps", 0, 400],
  ["jobs", "Min jobs YoY %", -100, 100],
  ["growth", "Min rent YoY %", -100, 100],
  ["population", "Min population YoY %", -100, 100],
  ["supply", "Max permits YoY %", -100, 1000],
];
const keys = Object.keys(cities);
function Details({ r }: { r: Row }) {
  return (
    <div className="text-xs leading-relaxed mt-3 space-y-2">
      <p>
        {r.box} · IRR hurdle {pct(r.hurdle)} · DSCR target {mult(r.coverage)} ·{" "}
        {r.monthly ? "Extended unit downtime" : "Annual delay proxy"} · saved
        ask {usd(r.ask, false)} · bid ceiling {usd(r.ceiling, false)}
      </p>
      <div className="grid sm:grid-cols-2 gap-3">
        {[r.base, r.stress].map((x, i) => (
          <div key={i} className="border border-border p-3">
            <b>{i ? "Combined stress" : "Base at test price"}</b>
            <p>
              Equity {usd(x.equity, false)} · Deficits {usd(x.reserve, false)} ·
              Loan {usd(x.debt, false)}
            </p>
            <p>
              IRR {pct(x.irr, 2)} · Multiple {mult(x.multiple)} · Min DSCR{" "}
              {x.debt ? mult(x.dscr) : "Cash"} · NPV {usd(x.npv, false)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
function Exposure({
  held,
  best,
  budget,
}: {
  held: Row[];
  best: Row[];
  budget: number;
}) {
  const area = (r: Row) => marketKey(r.market) ?? r.market.toLowerCase().trim();
  const all = [...held, ...best];
  return (
    <section className="panel p-4 space-y-3 text-sm">
      <h2 className="font-display text-xl">Portfolio exposure</h2>
      <p>
        Closed basis <b>{usd(sum(held, (r) => r.base.basis))}</b> · Proposed
        basis <b>{usd(sum(best, (r) => r.base.basis))}</b> · Combined base debt{" "}
        <b>{usd(sum(all, (r) => r.base.debt))}</b>
      </p>
      {!all.length && (
        <p className="text-muted-foreground">
          No closed holdings or proposed acquisitions. The pipeline is not
          treated as invested capital.
        </p>
      )}
      {[...new Set(all.map(area))].map((key) => {
        const rows = all.filter((r) => area(r) === key),
          newRows = best.filter((r) => area(r) === key);
        return (
          <p className="border-t border-border pt-2" key={key}>
            <b>{rows[0].market}</b> · {rows.length} assets ·{" "}
            {pct(
              (100 * sum(rows, (r) => r.base.basis)) /
                sum(all, (r) => r.base.basis),
            )}{" "}
            of basis · {usd(sum(newRows, capital))} new funding (
            {budget ? pct((100 * sum(newRows, capital)) / budget) : "—"} of
            budget)
          </p>
        );
      })}
    </section>
  );
}
export default function Strategy() {
  const [p, set] = useState(defaults),
    [draft, edit] = useState(defaults);
  const watch = useWatch();
  const input = scenario(p);
  const query = useQuery({
    queryKey: ["stress-v1", input],
    queryFn: ({ signal }) => stressPortfolio(input, { signal }),
    retry: 1,
    staleTime: 30000,
  });
  const feeds = useQueries({
    queries: keys.map((k) =>
      getGetMarketIntelQueryOptions(k, {
        query: { retry: 1, staleTime: 900000 },
      }),
    ),
  });
  const markets = keys
    .map((k, i) => rank(k, feeds[i].isError ? undefined : feeds[i].data, p))
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  const result = allocate(query.data ?? [], p, markets);
  const { best, held, decisions, used } = result;
  const dirty = controls.some(([k]) => p[k] !== draft[k]);
  const busy = query.isFetching || feeds.some((f) => f.isFetching);
  function field([k, label, min, max]: (typeof controls)[number]) {
    return (
      <label className="text-xs min-w-0" key={k}>
        {label}
        <input
          className="field num mt-1 w-full"
          value={Number.isFinite(draft[k]) ? draft[k] : ""}
          type="number"
          onInvalid={(e) => {
            const section = e.currentTarget.closest("details");
            if (section) section.open = true;
          }}
          min={min}
          max={max}
          step={controls.slice(7).some(([key]) => key === k) ? 0.1 : 1}
          required
          onChange={(e) => edit({ ...draft, [k]: e.target.valueAsNumber })}
        />
      </label>
    );
  }
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([brief(result, markets, p)], { type: "text/plain" }),
    );
    a.download = "ACQ-investment-committee.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <>
      <PageHead
        title="Portfolio strategy"
        kicker="Capital allocation · Investment committee"
        subtitle="Test the active pipeline against a single equity budget."
      >
        <Btn
          variant="line"
          disabled={busy}
          onClick={() => {
            query.refetch();
            feeds.forEach((f) => f.refetch());
          }}
        >
          <RefreshCw size={14} className={busy ? "animate-spin" : ""} />
          Refresh
        </Btn>
        <Btn
          disabled={dirty || busy || !query.data || query.isError}
          onClick={download}
        >
          <Download size={14} />
          IC brief
        </Btn>
      </PageHead>
      <form
        className="panel p-4 mb-5 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!dirty) query.refetch();
          set({ ...draft });
        }}
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-[1.4fr_repeat(6,1fr)] gap-3">
          {controls.slice(0, 7).map(field)}
        </div>
        <details>
          <summary className="text-xs cursor-pointer underline underline-offset-2">
            Market ranking criteria
          </summary>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3">
            {controls.slice(7).map(field)}
          </div>
        </details>
        <div className="flex items-center flex-wrap gap-3">
          <Btn type="submit" variant="ink">
            Run strategy
          </Btn>
          <button
            type="button"
            className="text-xs underline"
            onClick={() =>
              edit({ ...draft, rate: 0, exit: 0, rent: 0, delay: 0 })
            }
          >
            Clear shocks
          </button>
          <button
            type="button"
            className="text-xs underline"
            onClick={() => {
              edit(defaults);
              set(defaults);
            }}
          >
            Reset
          </button>
          <span role="status" className="text-xs text-muted-foreground">
            {dirty
              ? "Unapplied edits · results reflect the last run."
              : busy
                ? "Checking evidence…"
                : "Read-only scenario · saved deals unchanged"}
          </span>
        </div>
      </form>
      {query.isError ? (
        <p role="alert">
          Could not run the strategy. Check inputs and refresh.
        </p>
      ) : query.isPending ? (
        <p>Repricing deals and testing coverage…</p>
      ) : (
        <div className="space-y-5">
          <div className="obsidian-band grid grid-cols-2 xl:grid-cols-4">
            {[
              ["Active pipeline", `${decisions.length} deals`],
              ["Advance", `${best.length} of ${decisions.length}`],
              ["Funding required", usd(used)],
              ["Unallocated", usd(p.budget - used)],
            ].map(([label, v]) => (
              <div key={label} className="border-r border-white/15 p-4">
                <div className="eyebrow !text-white/75">{label}</div>
                <div className="num mt-1 text-gold text-2xl">{v}</div>
              </div>
            ))}
          </div>
          <section className="panel">
            <div className="schedule-bar p-3 text-xs font-mono uppercase tracking-wider">
              Committee recommendation
            </div>
            <div className="p-4 border-b border-border">
              <h2 className="font-display text-xl">
                {best.length
                  ? `Advance ${best.map((x) => x.name).join(" and ")} for diligence`
                  : "Hold cash"}
              </h2>
              <p className="text-sm mt-1">
                {best.length
                  ? `Weighted NPV ${usd(result.weighted, false)}. Base ${usd(sum(best, (r) => r.base.npv))} · downside ${usd(sum(best, (r) => r.stress.npv))}. Confirm terms before committing capital.`
                  : !decisions.length
                    ? "No active opportunities. Add a deal in Pipeline."
                    : `No combination clears all screens. ${decisions.filter((d) => d.r.price > d.r.ceiling).length} of ${decisions.length} test prices exceed the bid ceiling.`}
              </p>
            </div>
            {watch.failed && (
              <p role="alert" className="text-signal p-2">
                Could not save your watchlist. Check browser storage.
              </p>
            )}
            {decisions.map((item) => {
              const { r, reason, action, score } = item;
              return (
                <div className="border-b border-border p-4" key={r.id}>
                  <div className="grid grid-cols-2 xl:grid-cols-[minmax(220px,2fr)_1fr_1fr_1fr_1fr_90px] items-center gap-3 text-sm">
                    <div className="flex items-center gap-2 col-span-2 xl:col-span-1">
                      <Star item={item} watch={watch} />
                      <div>
                        <Link
                          href={"/deals/" + r.id}
                          className="font-semibold hover:underline"
                        >
                          {r.name}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {r.market} · {score}/100
                        </p>
                      </div>
                    </div>
                    {[
                      [`Test price`, usd(r.price, false)],
                      ["Funding", usd(capital(r))],
                      [
                        "IRR · base → stress",
                        pct(r.base.irr) + " → " + pct(r.stress.irr),
                      ],
                      [
                        "Stress DSCR",
                        r.stress.debt ? mult(r.stress.dscr) : "Cash",
                      ],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <div className="text-xs text-muted-foreground">{k}</div>
                        <span className="num">{v}</span>
                      </div>
                    ))}
                    <b
                      className={
                        "font-mono uppercase text-xs " +
                        (action === "Advance"
                          ? "text-gain"
                          : action === "Pass"
                            ? "text-signal"
                            : "")
                      }
                    >
                      {action}
                    </b>
                  </div>
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs text-muted-foreground">
                      {reason}
                    </summary>
                    <Details r={r} />
                  </details>
                </div>
              );
            })}
          </section>
          <section className="panel">
            <div className="schedule-bar p-3 text-xs uppercase tracking-wider font-mono">
              Market ranking · Year-over-year change
            </div>
            <div className="overflow-x-auto">
              <table className="dt w-full whitespace-nowrap">
                <thead>
                  <tr>
                    <th>Market</th>
                    <th>Score</th>
                    <th>Jobs ≥ {p.jobs}%</th>
                    <th>Rent ≥ {p.growth}%</th>
                    <th>Population ≥ {p.population}%</th>
                    <th>Permits ≤ {p.supply}%</th>
                  </tr>
                </thead>
                <tbody>
                  {markets.map((m) => (
                    <tr key={m.key}>
                      <td>
                        <Link href={"/markets/" + m.key} className="underline">
                          {m.name}
                        </Link>
                      </td>
                      <td>
                        <b>{m.score ?? "Incomplete"}</b>
                      </td>
                      {m.changes.map((v, i) => (
                        <td key={i}>
                          {pct(v, 2)}{" "}
                          <span className="text-muted-foreground text-[10px]">
                            {m.dates[i].slice(0, i === 2 ? 4 : 7)}
                          </span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground p-3">
              25 points per threshold met. Metro jobs and asking rents, county
              population and trailing 12-month metro permits for 2+ unit
              structures. Missing or outdated readings leave the market
              unranked. Open a market for sources.
            </p>
          </section>
          <Watchlist watch={watch} decisions={decisions} />
          <Exposure held={held} best={best} budget={p.budget} />
          <details className="panel p-4 text-sm">
            <summary className="cursor-pointer font-semibold">
              Scoring, allocation and downside assumptions
            </summary>
            <div className="space-y-2 mt-3">
              <p>
                Priority score: 40 points for ceiling divided by test price, 25
                for stressed minimum annual DSCR against target (full credit for
                cash), 15 for stressed multiple above 1× and 20 for market fit.
                Each component is capped; incomplete markets earn no points.
                Priority is not approval.
              </p>
              <p>
                {result.exact
                  ? "All eligible subsets compared"
                  : "More than 16 eligible deals: approximate selection by weighted NPV per dollar"}
                . Objective: maximize 75% base plus 25% stressed NPV discounted
                at each deal’s IRR hurdle. These are policy weights, not
                probabilities. Above-ceiling bids, flagged checklist items,
                stress coverage below 1×, capital losses and nonpositive
                weighted value are excluded.
              </p>
              <p>
                Funding is the larger of base and stressed closing equity plus
                all negative future net periods in that case. Per-market limit
                applies to new equity budget, not selected equity. Closed deals
                use saved underwriting for exposure and buy-box count limits,
                not new capital. Passed deals excluded.
              </p>
              <p>
                Both cases use the test price without refinancing. Downside
                re-sizes debt at a higher loan rate, reduces rents throughout
                the hold and expands the exit cap. Detailed models extend each
                turn’s downtime. Annual models deduct delay months of year-one
                effective gross income after funding with no expense relief.
                This is a conservative proxy, not a forecast.
              </p>
            </div>
          </details>
        </div>
      )}
    </>
  );
}
