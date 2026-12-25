import { Calibration } from "../learning/calibration";
import { marketKey } from "../lib/market";
import { useState } from "react";
import { Link, useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  simulateRisk,
  useListDeals,
  type RiskReport,
  type RiskScenario,
  type CalibrationPoint,
  type DealSummary,
} from "@workspace/api-client-react";
import { Download, RefreshCw } from "lucide-react";
import { PageHead } from "../components/shell";
import { Btn } from "../components/ui-kit";
import {
  brief,
  defaults,
  fields,
  distribution,
  levels,
  methodology,
  money,
  percent,
} from "../risk/report";
import { usd } from "../lib/fmt";
const bar = "schedule-bar p-3 text-xs font-mono uppercase tracking-wider";
export default function Risk() {
  const { id } = useParams<{ id: string }>();
  const list = useListDeals();
  if (list.isError)
    return (
      <p>
        Pipeline unavailable.{" "}
        <button className="underline" onClick={() => list.refetch()}>
          Retry
        </button>
      </p>
    );
  if (!list.data) return <p>Loading saved deals…</p>;
  if (!list.data.length)
    return (
      <Link href="/pipeline" className="underline">
        Add a deal in Pipeline to run a simulation.
      </Link>
    );
  return <Lab key={id ?? "all"} deals={list.data} id={id} />;
}
function Lab({ deals, id }: { deals: DealSummary[]; id?: string }) {
  const active = deals
    .filter((d) => !["closed", "passed"].includes(d.stage))
    .map((d) => d.id);
  const [run, apply] = useState<RiskScenario>(() => ({
    ...defaults,
    ids: id
      ? deals.filter((d) => d.id === id).map((d) => d.id)
      : active.length <= 20
        ? active
        : [],
  }));
  const [form, edit] = useState(run);
  const dirty = JSON.stringify(form) !== JSON.stringify(run);
  const result = useQuery({
    queryKey: ["risk", run],
    queryFn: ({ signal }) => simulateRisk(run, { signal }),
    enabled: !!run.ids.length,
    staleTime: 30000,
    retry: false,
    gcTime: 60000,
  });
  const report = result.data;
  const market =
    form.ids.length === 1
      ? marketKey(deals.find((d) => d.id === form.ids[0])?.market ?? "")
      : undefined;
  const [source, recordSource] = useState<{
    id: string;
    points: CalibrationPoint[];
  }>();
  const copied =
    source?.points.filter(
      (x) => form[x.metric as keyof typeof defaults] === x.sigma,
    ) ?? [];
  const crossMarket =
    copied.length > 0 && (!market || source?.id !== form.ids[0]);
  const note = copied
    .map(
      (x) =>
        `${x.label}: ${x.sigma} ${x.unit} · ${x.count} annual changes ${x.start} – ${x.end} · ${x.source} ${x.url}`,
    )
    .join("\n");
  function download() {
    if (!report) return;
    const el = document.createElement("a");
    el.href = URL.createObjectURL(
      new Blob(
        [brief(report, run), note ? "\n\nHISTORICAL PROXIES\n" + note : ""],
        { type: "text/plain" },
      ),
    );
    el.download = `ACQ-Risk-${run.seed}.txt`;
    el.click();
    setTimeout(() => URL.revokeObjectURL(el.href), 1000);
  }
  function field([k, title, min, max]: (typeof fields)[number]) {
    return (
      <label className="text-xs min-w-0" key={k}>
        {title}
        <input
          className="field num w-full mt-1"
          type="number"
          required
          min={min}
          max={max}
          step={k === "seed" ? 1 : 0.01}
          value={Number.isFinite(form[k]) ? form[k] : ""}
          onChange={(e) => edit({ ...form, [k]: e.target.valueAsNumber })}
        />
      </label>
    );
  }
  return (
    <>
      <PageHead
        kicker="Underwriting · 10,000 trials"
        title="Monte Carlo risk"
        subtitle="Test the downside at asking prices and solve for a risk-adjusted bid."
      >
        <Btn
          variant="line"
          onClick={download}
          disabled={!report || dirty || result.isFetching || result.isError}
        >
          <Download size={14} />
          Risk brief
        </Btn>
      </PageHead>
      {market && (
        <details
          className="mb-4"
          open={
            new URLSearchParams(location.search).has("history") || undefined
          }
        >
          <summary className="cursor-pointer underline text-sm mb-2">
            Review historical calibration
          </summary>
          <Calibration
            city={market}
            form={form}
            apply={(v, points) => {
              edit(v);
              recordSource({ id: v.ids[0], points });
            }}
          />
        </details>
      )}
      {copied.length > 0 && (
        <p role="status" className="text-sm mb-3">
          {crossMarket
            ? "Selection changed. Reset inputs before using a different market."
            : `Historical proxies: ${copied.map((x) => x.label).join(", ")}. ${dirty ? "Review the inputs and run the simulation." : "Applied to this simulation."}`}
        </p>
      )}
      <form
        className="panel mb-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (crossMarket) return;
          if (!dirty) result.refetch();
          else apply(form);
        }}
      >
        <div className="grid lg:grid-cols-[minmax(240px,1fr)_2.3fr]">
          <div className="p-4 border-b lg:border-b-0 lg:border-r border-border">
            <div className="flex items-center justify-between mb-2">
              <b className="eyebrow">Deals · {form.ids.length}/20</b>
              <div className="flex gap-3 text-xs underline">
                {active.length <= 20 && (
                  <button
                    type="button"
                    onClick={() => edit({ ...form, ids: active })}
                  >
                    Active
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => edit({ ...form, ids: [] })}
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="max-h-44 overflow-auto">
              {deals.map((d) => (
                <label
                  className="flex items-center gap-2 text-sm py-1.5 cursor-pointer"
                  key={d.id}
                >
                  <input
                    type="checkbox"
                    className="accent-ink"
                    checked={form.ids.includes(d.id)}
                    disabled={form.ids.length >= 20 && !form.ids.includes(d.id)}
                    onChange={(e) =>
                      edit({
                        ...form,
                        ids: e.target.checked
                          ? [...form.ids, d.id]
                          : form.ids.filter((x) => x !== d.id),
                      })
                    }
                  />
                  {d.dealName}
                  {["passed", "closed"].includes(d.stage) && ` · ${d.stage}`}
                </label>
              ))}
            </div>
          </div>
          <div className="p-4 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {fields.slice(0, 3).map(field)}
            </div>
            <div className="flex items-center flex-wrap gap-3">
              <b className="eyebrow">
                Illustrative volatility · 1 standard deviation
              </b>
              <button
                type="button"
                className="underline text-xs"
                onClick={() =>
                  edit({
                    ...form,
                    rent: 0,
                    vacancy: 0,
                    expenses: 0,
                    rate: 0,
                    exit: 0,
                  })
                }
              >
                Zero shocks
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {fields.slice(3).map(field)}
            </div>
          </div>
        </div>
        <div className="border-t border-border px-4 py-3 flex items-center gap-3 flex-wrap">
          <Btn
            type="submit"
            disabled={crossMarket || !form.ids.length || result.isFetching}
          >
            <RefreshCw
              size={13}
              className={result.isFetching ? "animate-spin" : ""}
            />
            Run simulation
          </Btn>
          <button
            type="button"
            className="underline text-xs"
            onClick={() => {
              recordSource(undefined);
              edit({ ...defaults, ids: form.ids });
            }}
          >
            Reset inputs
          </button>
          <span role="status" className="text-xs text-muted-foreground">
            {!form.ids.length
              ? "Select 1–20 saved deals."
              : dirty
                ? "Unapplied changes · results reflect the last run."
                : result.isFetching
                  ? "Simulating 10,000 shared scenarios…"
                  : report
                    ? `Run ${new Date(report.generated).toLocaleString()} · seed ${run.seed} · read-only`
                    : "Ready"}
          </span>
        </div>
      </form>
      {result.isError ? (
        <p role="alert">
          {(result.error as any)?.data?.error ||
            "Risk analysis unavailable. Please retry."}
        </p>
      ) : report ? (
        <Results key={report.generated} report={report} run={run} />
      ) : null}
    </>
  );
}
function Results({ report, run }: { report: RiskReport; run: RiskScenario }) {
  const [focus, select] = useState("");
  const chosen = report.deals.find((d) => d.id === focus);
  const one = report.deals.length === 1;
  const o = chosen?.outcomes ?? report.portfolio;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl">
          {chosen?.name ?? (one ? report.deals[0].name : "Selected portfolio")}{" "}
          · at ask
        </h2>
        {!one && (
          <select
            className="field !w-auto max-w-full"
            aria-label="Outcome detail"
            value={focus}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">Portfolio · {report.deals.length} deals</option>
            {report.deals.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="grid grid-cols-2 xl:grid-cols-4 obsidian-band">
        {[
          ["Capital loss", percent(o.loss)],
          ["Meets " + run.target + "% IRR", percent(o.hit)],
          ["Any DSCR below 1×", percent(o.breach)],
          ["All three pass", percent(o.joint)],
        ].map(([label, v]) => (
          <div className="p-4 border-r border-white/15" key={label}>
            <div className="eyebrow !text-white/75">{label}</div>
            <div className="num text-gold text-[27px] mt-1">{v}</div>
          </div>
        ))}
      </div>
      <section className="panel">
        <div className={bar}>
          Risk-adjusted offers · {run.confidence}% required joint pass rate
        </div>
        <div className="overflow-x-auto">
          <table className="dt w-full whitespace-nowrap">
            <thead>
              <tr>
                {[
                  "Acquisition",
                  "Ask",
                  "Ceiling",
                  "Risk bid",
                  "Bid hurdle",
                  "Pass at bid",
                  "Loss at ask",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {report.deals.map((d) => (
                <tr className={focus === d.id ? "bg-gold/10" : ""} key={d.id}>
                  <td>
                    <Link className="underline" href={"/deals/" + d.id}>
                      {d.name}
                    </Link>
                  </td>
                  <td>{money(d.ask)}</td>
                  <td>{money(d.ceiling)}</td>
                  <td className="font-bold">
                    {d.offer ? money(d.offer) : "No bid"}
                  </td>
                  <td>{percent(d.hurdle)}</td>
                  <td>{d.offer ? percent(d.atOffer) : "—"}</td>
                  <td>{percent(d.outcomes.loss)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="p-4 text-xs leading-relaxed">
          Highest whole-dollar price at or below the original ceiling that
          preserves capital, meets the stricter IRR hurdle and covers annual
          debt service in the same trials. No bid means no positive qualifying
          price. These are model results, not valuation precision or a
          commitment.
        </div>
      </section>
      <section className="panel">
        <div className={bar}>
          Outcome distribution ·{" "}
          {chosen?.name ?? (one ? report.deals[0].name : "Portfolio")} at ask
        </div>
        <div className="grid sm:grid-cols-3 gap-3 p-4">
          {[
            ["Initial equity", o.equity],
            ["Mean loss · all trials", o.meanLoss],
            ["Mean loss · worst 5%", o.tailLoss],
          ].map(([label, v]) => (
            <div key={label}>
              <div className="eyebrow">{label}</div>
              <span className="num text-xl">{usd(Number(v), false)}</span>
            </div>
          ))}
        </div>
        <div className="overflow-auto">
          <table className="dt w-full whitespace-nowrap">
            <thead>
              <tr>
                <th>Percentile</th>
                {levels.map((l) => (
                  <th key={l}>{l}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {distribution(o).map((row) => (
                <tr key={row[0]}>
                  {row.map((v, i) => (
                    <td
                      key={i}
                      className={i === 3 ? "font-bold bg-gold/10" : ""}
                    >
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="p-4 text-xs leading-relaxed">
          P05 is the lower fifth percentile. Loss averages count profitable
          outcomes as zero loss. Target attainment uses NPV at {run.target}%
          across all trials. {o.missingIrr.toLocaleString()} trials excluded
          from IRR percentiles because no unique bracketed IRR was established.{" "}
          {one || chosen
            ? ""
            : "A breach in any selected deal counts against portfolio coverage."}
        </p>
      </section>
      <details className="panel p-4">
        <summary className="cursor-pointer text-sm font-semibold">
          Distribution assumptions, correlations and limitations
        </summary>
        {methodology.map((s) => (
          <p className="text-sm mt-3 leading-relaxed" key={s}>
            {s}
          </p>
        ))}
      </details>
    </div>
  );
}
