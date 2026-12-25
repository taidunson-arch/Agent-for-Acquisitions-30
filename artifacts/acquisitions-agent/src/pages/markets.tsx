import {usePrivateKey} from "../access/identity";
import { useState } from "react";
import { Link, useLocation, useParams, useSearch } from "wouter";
import { ArrowUpRight, Bookmark, RefreshCw, Search } from "lucide-react";
import {
  getGetDealQueryKey,
  useGetDeal,
  useGetMarketIntel,
  type MarketIntel,
  type MarketSignal,
  type DealDetail,
} from "@workspace/api-client-react";
import { PageHead } from "@/components/shell";
import { Btn, Sk } from "@/components/ui-kit";
import { cities, marketKey } from "@/lib/market";
import { num, usd, pct } from "@/lib/fmt";
const link =
  "inline-flex items-center gap-1 underline underline-offset-2 hover:text-signal";
function signalValue(s: MarketSignal) {
  return s.unit === "%"
    ? pct(s.value, 2)
    : s.key === "rent"
      ? usd(s.value, false)
      : num(s.value);
}
function period(s: MarketSignal) {
  return ["population", "vacancy"].includes(s.key)
    ? s.date.slice(0, 4)
    : s.scope === "US"
      ? s.date
      : s.date.slice(0, 7);
}
function delta(s: MarketSignal) {
  if (!s.prior) return "—";
  const points = s.unit === "%";
  const change = points ? s.value - s.prior : 100 * (s.value / s.prior - 1);
  return `${change > 0 ? "+" : ""}${change.toFixed(1)}${points ? " pp" : "%"}`;
}
function Benchmark({ deal, data }: { deal: DealDetail; data: MarketIntel }) {
  const a = deal.assumptions,
    plan = a.operatingPlan;
  const rent = plan?.enabled
    ? plan.rentRoll.reduce((n, r) => n + r.market * r.count, 0) / a.units
    : a.marketRent;
  const z = data.indicators.find((i) => i.key === "rent"),
    rate = data.indicators.find((i) => i.key === "treasury");
  return (
    <section className="panel p-4 border-l-[3px] border-l-gold mb-4">
      <div className="flex flex-wrap justify-between gap-2">
        <strong>{deal.dealName}</strong>
        <Link className={link} href={`/deals/${deal.id}`}>
          Return to deal
        </Link>
      </div>
      <div className="text-sm mt-2 space-y-1">
        {z && ["multifamily", "mixeduse"].includes(deal.assetType) && (
          <p>
            Modeled rent of <b>{usd(rent, false)}</b> is{" "}
            {pct(Math.abs(100 * (rent / z.value - 1)))}{" "}
            {rent >= z.value ? "above" : "below"} the metro index. Check unit
            mix and concessions before relying on this comparison.
          </p>
        )}
        {rate && deal.report.metrics.seniorLoan > 0 && (
          <p>
            Modeled loan rate {pct(a.ratePct, 2)} ·{" "}
            {Math.abs(Math.round((a.ratePct - rate.value) * 100))} bps{" "}
            {a.ratePct >= rate.value ? "above" : "below"} the 10-year Treasury.
            This is not a lender quote.
          </p>
        )}
        <p className="text-muted-foreground">
          Reference only. Saved assumptions and the{" "}
          {usd(deal.report.metrics.ceilingOffer, false)} bid ceiling are
          unchanged.
        </p>
      </div>
    </section>
  );
}
export default function Markets() {
  const { city = "raleigh" } = useParams<{ city: string }>(),
    [, nav] = useLocation();
  const id = new URLSearchParams(useSearch()).get("deal") || "";
  const query = useGetMarketIntel(city, {
    query: { staleTime: 900000, retry: 1 },
  });
  const deal = useGetDeal(id, {
    query: { queryKey: getGetDealQueryKey(id), enabled: !!id },
  });
  const data = query.data;
  return (
    <>
      <PageHead
        title="Market intelligence"
        kicker="Research · Multifamily"
        subtitle="Compare local conditions and identify properties for outreach."
      >
        <select
          className="field !w-auto"
          aria-label="Market"
          value={city}
          onChange={(e) => nav("/markets/" + e.target.value)}
        >
          {Object.entries(cities).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <Btn
          variant="line"
          disabled={query.isFetching}
          onClick={() => query.refetch()}
        >
          <RefreshCw
            size={14}
            className={query.isFetching ? "animate-spin" : ""}
          />
          Refresh
        </Btn>
      </PageHead>
      {query.isError && (
        <p className="text-signal mb-4" role="alert">
          Could not refresh market evidence.{" "}
          {data
            ? "Showing the previous snapshot."
            : "Choose a supported market or retry."}
        </p>
      )}
      {!data && query.isLoading && (
        <div className="space-y-4">
          <p role="status">Checking public data and HUD property records…</p>
          <Sk className="h-32" />
          <Sk className="h-72" />
        </div>
      )}
      {data && (
        <>
          {id && deal.data && marketKey(deal.data.market) === city && (
            <Benchmark deal={deal.data} data={data} />
          )}
          <div className="flex justify-between gap-2 flex-wrap text-xs mb-3">
            <span className="eyebrow">{data.market} · Public evidence</span>
            <span>
              Checked {new Date(data.fetchedAt).toLocaleString()} · 15 min cache
            </span>
          </div>
          {data.warnings.length > 0 && (
            <p className="panel p-3 text-signal text-sm mb-3" role="alert">
              {data.warnings.join(" · ")}
            </p>
          )}
          <div className="grid grid-cols-2 xl:grid-cols-4 obsidian-band mb-5">
            {["rent", "jobs", "treasury", "sofr"].map((k) => {
              const s = data.indicators.find((x) => x.key === k);
              return (
                <div key={k} className="p-4 border-r border-white/15">
                  <div className="eyebrow !text-white/75">{s?.label ?? k}</div>
                  <div className="num text-[27px] text-gold mt-1">
                    {s ? signalValue(s) : "—"}
                  </div>
                  <div className="text-xs text-white/75">
                    {s
                      ? `${s.stale ? "Outdated · " : ""}${s.prior ? delta(s) + " YoY · " : ""}${period(s)}`
                      : "Unavailable"}
                  </div>
                </div>
              );
            })}
          </div>
          <section className="panel mb-5">
            <div className="schedule-bar p-3 font-mono uppercase text-xs tracking-wider font-semibold">
              Demand, supply & credit
            </div>
            <div className="overflow-auto">
              <table className="dt w-full whitespace-nowrap">
                <thead>
                  <tr>
                    {[
                      "Indicator",
                      "Geography",
                      "Period",
                      "Latest",
                      "YoY",
                      "Source",
                    ].map((v) => (
                      <th key={v}>{v}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.indicators.map((s) => (
                    <tr key={s.key}>
                      <td>
                        {s.label}
                        {s.key === "permits" ? " · 12 mo" : ""}
                      </td>
                      <td>{s.scope}</td>
                      <td>
                        {period(s)}
                        {s.stale && (
                          <span className="text-signal"> · Outdated</span>
                        )}
                      </td>
                      <td className="font-bold">{signalValue(s)}</td>
                      <td>{delta(s)}</td>
                      <td>
                        <a
                          className={link}
                          href={s.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {s.source}
                          <ArrowUpRight size={12} />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="p-4 text-xs text-muted-foreground leading-relaxed">
              Zillow Observed Rent Index reflects metro multifamily asking
              rents, not signed leases. Permits are total authorizations less{" "}
              <a
                className={link}
                target="_blank"
                rel="noreferrer"
                href={
                  data.indicators.some((s) => s.key === "permits")
                    ? "https://fred.stlouisfed.org/series/" +
                      data.indicators
                        .find((s) => s.key === "permits")
                        ?.source.split(" · ")[1]
                        ?.replace("BPPRIV", "BP1FH")
                    : "https://www.census.gov/construction/bps/"
                }
              >
                single-family authorizations
              </a>
              , not units under construction or delivered. Rates are national
              benchmarks. Annual readings show the observation year.
            </div>
          </section>
          <Sourcing data={data} key={city} />
        </>
      )}
    </>
  );
}
function Sourcing({ data }: { data: MarketIntel }) {
  const [sales, setSales] = useState(false),
    [term, search] = useState(""),
    [only, filter] = useState(false);
  const storage = usePrivateKey("acq-shortlist-" + data.city);
  const [saved, setSaved] = useState<string[]>(() => {
    try {
      const a = JSON.parse(localStorage.getItem(storage) || "[]");
      return Array.isArray(a) ? a : [];
    } catch {
      return [];
    }
  });
  const [warning, warn] = useState(false);
  const toggle = (id: string) => {
    const list = saved.includes(id)
      ? saved.filter((v) => v !== id)
      : [...saved, id];
    setSaved(list);
    try {
      localStorage.setItem(storage, JSON.stringify(list));
    } catch {
      warn(true);
    }
  };
  const matches = (text: string) =>
    text.toLowerCase().includes(term.toLowerCase().trim());
  const prospects = data.leads.filter(
    (l) =>
      (!only || saved.includes(l.id)) &&
      matches(l.name + " " + l.address + " " + l.program),
  );
  const trades = data.sales.filter((s) => matches(s.property));
  return (
    <section className="panel">
      <div className="flex flex-wrap border-b border-ink">
        {["Property prospects", "Sale evidence"].map((label, i) => (
          <button
            key={label}
            aria-pressed={sales === !!i}
            className={`px-4 py-3 text-xs font-mono uppercase tracking-wider ${sales === !!i ? "bg-ink text-card" : ""}`}
            onClick={() => {
              setSales(!!i);
              search("");
            }}
          >
            {label} · {i ? data.sales.length : data.leads.length}
          </button>
        ))}
      </div>
      <div className="p-4 space-y-3 text-sm">
        {sales ? (
          <p>
            {data.city === "raleigh"
              ? "Wake County parcel records · latest 50 garden or elevator apartment records with at least 20 units and sales over $1M. A sale can span parcels. Verify the deed and allocation before using a price per unit."
              : "Selected published transactions, not a live deed feed. Dates refer to source reports. Confirm closing terms and unit counts before treating these as comparables."}
          </p>
        ) : (
          <p>
            HUD active FHA-insured properties · matched by address city · file
            updated {data.hudDate || "unknown"}. These are research leads,{" "}
            <b>not listings</b>. Confirm ownership and availability. Shortlist
            saved on this browser.
          </p>
        )}
        <div className="flex flex-wrap gap-3 items-center">
          <label className="flex gap-2 items-center border border-border px-3 py-2 flex-1 min-w-[205px]">
            <Search size={15} />
            <input
              value={term}
              onChange={(e) => search(e.target.value)}
              aria-label="Search properties"
              className="bg-transparent flex-1 min-w-0"
              placeholder={
                sales ? "Find a sale" : "Search properties, ZIP or program"
              }
            />
          </label>
          {!sales && (
            <>
              <button
                className={`flex gap-2 items-center py-2 px-3 border ${only ? "bg-ink text-card" : "border-border"}`}
                aria-pressed={only}
                onClick={() => filter(!only)}
              >
                <Bookmark size={14} />
                Shortlist (
                {data.leads.filter((l) => saved.includes(l.id)).length})
              </button>
              {data.leads.length > 0 && (
                <a className={link} href={data.leads[0].url}>
                  HUD workbook
                </a>
              )}
            </>
          )}
        </div>
        {warning && (
          <p role="alert">
            Storage disabled. This shortlist lasts only until you leave.
          </p>
        )}
        {sales
          ? trades.map((s) => (
              <div
                key={s.url + s.property}
                className="grid sm:grid-cols-[1fr_auto_auto] items-center gap-3 border-t border-border py-3"
              >
                <div>
                  <b>{s.property}</b>
                  <div className="text-xs mt-1">
                    {s.recorded ? "County record" : "Reported"} · {s.date} ·{" "}
                    {num(s.units)} units
                  </div>
                </div>
                <div className="num">
                  {usd(s.price, false)} · {usd(s.price / s.units, false)}/unit
                </div>
                <a
                  className={link}
                  target="_blank"
                  rel="noreferrer"
                  href={s.url}
                >
                  {s.source}
                  <ArrowUpRight size={14} />
                </a>
              </div>
            ))
          : prospects.map((l) => (
              <div
                key={l.id}
                className="flex flex-wrap items-center gap-3 py-3 border-t border-border"
              >
                <button
                  className="p-2"
                  aria-label={`Shortlist ${l.name}`}
                  aria-pressed={saved.includes(l.id)}
                  onClick={() => toggle(l.id)}
                >
                  <Bookmark
                    size={17}
                    className={saved.includes(l.id) ? "fill-gold" : ""}
                  />
                </button>
                <div className="flex-1 min-w-[180px]">
                  <strong>{l.name}</strong>
                  <div className="text-xs text-muted-foreground mt-1">
                    {l.address} · HUD {l.id}
                  </div>
                </div>
                <span className="font-mono text-xs">{l.program}</span>
                <Link
                  className={link}
                  href={
                    "/intake?" +
                    new URLSearchParams({
                      hud: l.id,
                      name: l.name,
                      address: l.address,
                      market: data.market,
                    })
                  }
                >
                  Start intake <ArrowUpRight size={14} />
                </Link>
              </div>
            ))}
        {!(sales ? trades : prospects).length && (
          <p className="py-5 text-muted-foreground">
            {only && !sales
              ? "No shortlisted properties match this search."
              : "No matching properties."}
          </p>
        )}
      </div>
    </section>
  );
}
