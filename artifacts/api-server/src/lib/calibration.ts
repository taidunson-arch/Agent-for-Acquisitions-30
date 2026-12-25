import { markets, download, rentUrl, type City } from "./marketSources";
import { fredRows, rentRows } from "./markets";
import type { Calibration, CalibrationPoint } from "@workspace/api-zod";
// One observation per year, using the same calendar month for each endpoint.
export function annualSigma(
  series: Map<string, number>,
  metric: string,
  asOf = Date.now(),
) {
  const monthly = new Map<string, number>();
  for (const [d, v] of [...series].sort(([a], [b]) => a.localeCompare(b)))
    if (Date.parse(d) <= asOf && Number.isFinite(v))
      monthly.set(d.slice(0, 7), v);
  const end = [...monthly.keys()].at(-1);
  if (!end) throw Error("Empty history");
  const year = +end.slice(0, 4),
    key = (y: number) => String(y) + end.slice(4);
  const changes: number[] = [];
  let start = "";
  for (let y = year - 9; y <= year; y++) {
    const a = monthly.get(key(y - 1)),
      b = monthly.get(key(y));
    if (a == null || b == null || (metric === "rent" && a <= 0)) continue;
    start ||= key(y - 1);
    changes.push(
      metric === "rent"
        ? (b / a - 1) * 100
        : (b - a) * (metric === "rate" ? 100 : 1),
    );
  }
  if (changes.length < 5) throw Error("Insufficient history");
  const mean = changes.reduce((s, x) => s + x, 0) / changes.length;
  const sigma = Math.sqrt(
    changes.reduce((s, x) => s + (x - mean) ** 2, 0) / (changes.length - 1),
  );
  const age = (asOf - Date.parse(end + "-01")) / 86400000;
  return {
    start,
    end,
    count: changes.length,
    sigma: Math.round(sigma * 100) / 100,
    usable:
      age < ({ rate: 75, rent: 120, vacancy: 900 }[metric] ?? 0) &&
      sigma <= ({ rate: 600, rent: 40, vacancy: 20 }[metric] ?? 0),
  };
}
const cache = new Map<City, { until: number; request: Promise<Calibration> }>();
async function load(city: City) {
  const m = markets[city],
    name = m.name + ", " + m.state;
  const warnings: string[] = [];
  async function point(
    metric: string,
    label: string,
    unit: string,
    id: string,
  ) {
    try {
      const csv = await (
        await download(
          id
            ? "https://fred.stlouisfed.org/graph/fredgraph.csv?id=" + id
            : rentUrl,
        )
      ).text();
      const stats = annualSigma(
        id ? fredRows(csv, id) : rentRows(csv, name),
        metric,
      );
      if (!stats.usable)
        warnings.push(label + " is stale or outside model limits.");
      return {
        ...stats,
        metric,
        label,
        unit,
        source: id ? "FRED · " + id : "Zillow Research · ZORI",
        url: id
          ? "https://fred.stlouisfed.org/series/" + id
          : "https://www.zillow.com/research/data/",
      };
    } catch {
      warnings.push(label + ": insufficient or unavailable history.");
      return undefined;
    }
  }
  const series = (
    await Promise.all([
      point("rent", m.name + " metro multifamily rents", "%", ""),
      point("vacancy", m.state + " rental vacancy", "pp", m.state + "RVAC"),
      point("rate", "US 10-year Treasury", "bps", "DGS10"),
    ])
  ).filter((s): s is CalibrationPoint => !!s);
  return { city, series, warnings };
}
export function calibration(city: City) {
  const hit = cache.get(city);
  if (hit && hit.until > Date.now()) return hit.request;
  const request = load(city);
  const item = { until: Date.now() + 3600000, request };
  cache.set(city, item);
  request.then(
    (r) => {
      if (r.warnings.length) item.until = Date.now() + 60000;
    },
    () => cache.delete(city),
  );
  return request;
}
