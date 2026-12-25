import {agency} from "./ratePolicy";
export {agency};
import type { MarketIntel, MarketSignal } from "@workspace/api-zod";
import {
  cityFor,
  download,
  markets,
  prospects,
  rentUrl,
  sales,
  type City,
} from "./marketSources";

type Series = Map<string, number>;
export function fredRows(csv: string, id: string) {
  const [head, ...lines] = csv.trim().split(/\r?\n/);
  if (head.split(",")[1] !== id) throw Error("Unknown series");
  const map: Series = new Map();
  for (const line of lines) {
    const [date, raw] = line.split(",");
    if (
      /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      raw?.trim() &&
      Number.isFinite(Number(raw))
    )
      map.set(date, Number(raw));
  }
  return map;
}
const parseFred = async (id: string) =>
  fredRows(
    await (
      await download("https://fred.stlouisfed.org/graph/fredgraph.csv?id=" + id)
    ).text(),
    id,
  );
const seriesCache = new Map<
  string,
  { until: number; request: Promise<Series> }
>();
export function fred(id: string) {
  const old = seriesCache.get(id);
  if (old && old.until > Date.now()) return old.request;
  const entry = { until: Date.now() + 900000, request: parseFred(id) };
  seriesCache.set(id, entry);
  entry.request.catch(() => seriesCache.delete(id));
  return entry.request;
}
export function rentRows(csv: string, name: string) {
  const lines = csv.split(/\r?\n/),
    dates = lines[0].split(",");
  const row = lines.find((s) => s.includes(`,"${name}",msa,`));
  if (!row) throw Error("Metro unavailable");
  const values = row.replace(`"${name}"`, "metro").split(",");
  const map: Series = new Map();
  dates.forEach((date, i) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && Number(values[i]) > 0)
      map.set(date, Number(values[i]));
  });
  return map;
}
export function permits(total: Series, single: Series) {
  const result: Series = new Map();
  for (const [date, value] of total) {
    const one = single.get(date);
    if (one == null || one > value) continue;
    const month = Date.parse(date);
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      const d = new Date(month);
      d.setUTCMonth(d.getUTCMonth() - i);
      const key = d.toISOString().slice(0, 10);
      const all = total.get(key),
        sf = single.get(key);
      if (sf == null || all == null || sf > all) {
        sum = -1;
        break;
      }
      sum += all - sf;
    }
    if (sum >= 0) result.set(date, sum);
  }
  return result;
}
export function latest(series: Series, days: number) {
  const date = Array.from(series.keys())
    .filter((d) => Date.parse(d) <= Date.now())
    .sort()
    .at(-1);
  if (!date) throw Error("No observations");
  const prev = String(Number(date.slice(0, 4)) - 1) + date.slice(4, 7);
  const prior =
    days < 20
      ? null
      : ([...series].find(([d]) => d.startsWith(prev))?.[1] ?? null);
  return {
    date,
    value: series.get(date)!,
    prior,
    stale: Date.now() - Date.parse(date) > days * 86400000,
  };
}
async function load(city: City, mode = "directory"): Promise<MarketIntel> {
  const m = markets[city],
    market = `${m.name}, ${m.state}`,
    scope = m.metro + " metro";
  const warnings: string[] = [];
  async function signal(
    key: string,
    label: string,
    area: string,
    id: string,
    unit: string,
    days: number,
    provider?: () => Promise<Series>,
    scale = 1,
  ): Promise<MarketSignal | undefined> {
    const national = area === "US";
    if ((national && mode === "market") || (!national && mode === "debt"))
      return;
    try {
      const s = latest(await (provider ? provider() : fred(id)), days);
      const rent = key === "rent";
      return {
        ...s,
        prior: s.prior === null ? null : s.prior * scale,
        value: s.value * scale,
        key,
        label,
        scope: area,
        unit,
        source: rent ? "Zillow Research · ZORI" : "FRED · " + id,
        url: rent
          ? "https://www.zillow.com/research/data/"
          : "https://fred.stlouisfed.org/series/" + id,
      };
    } catch {
      warnings.push(label + " unavailable");
      return undefined;
    }
  }
  const all = m.prefix + "BPPRIV",
    single = m.prefix + "BP1FH";
  const [signals, transactions, hud] = await Promise.all([
    Promise.all([
      signal("treasury", "10-year Treasury", "US", "DGS10", "%", 10),
      signal("sofr", "SOFR", "US", "SOFR", "%", 10),
      signal(
        "jobs",
        "Nonfarm jobs",
        scope,
        m.prefix + "NA",
        "jobs",
        100,
        undefined,
        1000,
      ),
      signal(
        "population",
        "Population",
        m.county + " County",
        m.population,
        "people",
        900,
        undefined,
        1000,
      ),
      signal(
        "rent",
        "Multifamily asking rent",
        m.name + " metro",
        "",
        "$/mo",
        100,
        async () => rentRows(await (await download(rentUrl)).text(), market),
      ),
      signal(
        "vacancy",
        "Rental vacancy",
        m.state + " statewide",
        m.state + "RVAC",
        "%",
        900,
      ),
      signal(
        "permits",
        "Units permitted · 2+",
        scope,
        all,
        "units / 12 mo",
        100,
        async () => {
          const [a, b] = await Promise.all([fred(all), fred(single)]);
          return permits(a, b);
        },
      ),
    ]),
    mode === "debt"
      ? []
      : sales(city).catch(() => {
          warnings.push("Sale records unavailable");
          return [];
        }),
    mode !== "directory"
      ? { date: "", leads: [] }
      : prospects(city).catch(() => {
          warnings.push("HUD property directory unavailable");
          return { date: "", leads: [] };
        }),
  ]);
  return {
    city,
    market,
    fetchedAt: new Date().toISOString(),
    indicators: signals.filter((s): s is MarketSignal => !!s),
    sales: transactions,
    leads: hud.leads,
    hudDate: hud.date,
    warnings,
  };
}
export function marketIntel(city: City) {
  return load(city);
}
export async function marketEvidence(market: string, mode: string) {
  if (!["debt", "market", "committee"].includes(mode)) return [];
  const key = cityFor(market);
  if (!key && mode === "market")
    return ["External market series not mapped for this geography."];
  // National rates do not depend on a city. Never substitute local observations.
  const data = await load(key ?? "raleigh", key ? mode : "debt");
  const lines = data.indicators
    .filter((s) =>
      mode === "debt"
        ? s.unit === "%" && s.scope === "US"
        : mode === "market"
          ? s.scope !== "US"
          : true,
    )
    .map(
      (s) =>
        `${s.source} · ${s.scope} · ${s.label} ${Number(s.value.toFixed(2))} ${s.unit} on ${s.date}${s.prior == null ? "" : ` · prior year ${Number(s.prior.toFixed(2))}`}${s.stale ? " · STALE" : ""} · ${s.url}`,
    );
  if (mode !== "debt")
    for (const t of data.sales.slice(0, 3))
      lines.push(
        `${t.source} · ${t.recorded ? "Recorded parcel" : "Reported transaction"} · ${t.property} · ${t.date} · $${t.price.toLocaleString("en-US")} · ${t.units} units · ${t.url}`,
      );
  if (data.warnings.length)
    lines.push(`Unavailable: ${data.warnings.sort().join("; ")}`);
  if (!key && mode === "committee")
    lines.push("Local data not mapped for this geography.");
  return lines;
}
export async function benchmarks() {
  const rates = await Promise.all(
    ["DGS10", "SOFR"].map(async (id) => {
      const label = id === "DGS10" ? "10-year Treasury" : "Overnight SOFR";
      try {
        const { date, value, stale } = latest(await fred(id), 10);
        return {
          label,
          value: value.toFixed(2) + "%",
          delta: `FRED · ${id} · ${date}${stale ? " · STALE" : ""}`,
        };
      } catch {
        return { label, value: "Unavailable", delta: "FRED · " + id };
      }
    }),
  );
  return [...rates, agency];
}
