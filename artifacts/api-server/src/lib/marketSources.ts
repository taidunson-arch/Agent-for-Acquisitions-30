import { Worker } from "node:worker_threads";
import type { MarketSale, MarketProspect } from "@workspace/api-zod";

export const markets = {
  raleigh: {
    name: "Raleigh",
    state: "NC",
    metro: "Raleigh-Cary",
    county: "Wake",
    population: "NCWAKE3POP",
    prefix: "RALE537",
  },
  nashville: {
    name: "Nashville",
    state: "TN",
    metro: "Nashville-Davidson",
    county: "Davidson",
    population: "TNDAVI5POP",
    prefix: "NASH947",
  },
  columbus: {
    name: "Columbus",
    state: "OH",
    metro: "Columbus",
    county: "Franklin",
    population: "OHFRAN0POP",
    prefix: "COLU139",
  },
  tampa: {
    name: "Tampa",
    state: "FL",
    metro: "Tampa-St. Petersburg",
    county: "Hillsborough",
    population: "FLHILL7POP",
    prefix: "TAMP312",
  },
} as const;
export type City = keyof typeof markets;
export function cityFor(market: string): City | undefined {
  return (Object.keys(markets) as City[]).find((key) =>
    new RegExp(
      `^${key}(?:[ -][^,]+)?,?\\s*${markets[key].state}$|^${key}$`,
      "i",
    ).test(market.trim()),
  );
}
// URLs here are fixed by the supported markets, never user-provided.
const feeds = new Map<
  string,
  { until: number; request: Promise<{ bytes: ArrayBuffer; modified: string }> }
>();
export async function download(url: string) {
  let entry = feeds.get(url);
  if (!entry || entry.until <= Date.now()) {
    const request = (async () => {
      const r = await fetch(url, {
        signal: AbortSignal.timeout(url === hud ? 8000 : 3000),
      });
      if (!r.ok) throw Error("Source unavailable");
      const bytes = await r.arrayBuffer();
      if (!bytes.byteLength) throw Error("Empty source");
      return { bytes, modified: r.headers.get("last-modified") ?? "" };
    })();
    const current = {
      request,
      until: Date.now() + (url === hud ? 21600000 : 900000),
    };
    feeds.set(url, current);
    request.catch(() => {
      current.until = Date.now() + 300000;
    });
    entry = current;
  }
  const { bytes, modified } = await entry.request;
  return new Response(bytes, { headers: { "last-modified": modified } });
}
export const rentUrl =
  "https://files.zillowstatic.com/research/public_csvs/zori/Metro_zori_uc_mfr_sm_month.csv";
const hud =
  "https://www.hud.gov/sites/default/files/Housing/documents/InsuredActiveMultifamilyFHAPropertyAddresses.xlsx";
const wake =
  "https://maps.wakegov.com/arcgis/rest/services/Property/Parcels/MapServer/0/query";
// Report dates, not deed dates. Editorial references are not a rolling sales feed.
const reports: Record<City, MarketSale[]> = {
  raleigh: [],
  tampa: [
    {
      property: "The Preserve at Tampa Palms",
      price: 67500000,
      units: 378,
      date: "2026-06-17",
      source: "Tampa Bay Business & Wealth",
      url: "https://tbbwmag.com/2026/06/17/preserve-tampa-palms-sale",
      recorded: false,
    },
  ],
  nashville: [
    {
      property: "2 City Place",
      price: 70250000,
      units: 343,
      date: "2026-12-14",
      source: "Traded",
      url: "https://traded.co/deals/tennessee/multifamily/sale/cary-rosenblum-elmington-capital-acquires-at-2-city-place-for-70250000",
      recorded: false,
    },
  ],
  columbus: [
    { property: "Trotters Park", units: 144, price: 31465000 },
    { property: "Arlington Pointe Apartments", units: 112, price: 12250000 },
  ].map((r) => ({
    ...r,
    date: "2026-09-24",
    source: "Realist Capital",
    url: "https://www.realistcapital.com/2026/09/24/columbus-multifamily-absorption-hits-a-five-year-high-as-overall-vacancy-eases-q3-2026-market-analysis",
    recorded: false,
  })),
};
export async function sales(city: City): Promise<MarketSale[]> {
  if (city !== "raleigh") return reports[city];
  const query = (where: string, n: string) =>
    wake +
    "?" +
    new URLSearchParams({
      where,
      outFields:
        "REID,SITE_ADDRESS,TYPE_USE_DECODE,TOTSALPRICE,SALE_DATE,TOTUNITS,YEAR_BUILT",
      orderByFields: "SALE_DATE DESC",
      returnGeometry: "false",
      resultRecordCount: n,
      f: "json",
    });
  const data = (await (
    await download(
      query(
        "TYPE_USE_DECODE IN ('GRDN APT','ELEV APT') AND TOTUNITS >= 20 AND TOTSALPRICE > 1000000",
        "50",
      ),
    )
  ).json()) as { features: { attributes: Record<string, string | number> }[] };
  return data.features
    .map((x) => x.attributes)
    .filter(
      (r) =>
        r.SITE_ADDRESS &&
        /^\d+$/.test(String(r.REID)) &&
        Number(r.SALE_DATE) > 0 &&
        Number(r.SALE_DATE) <= Date.now() &&
        Number(r.TOTUNITS) > 0 &&
        Number(r.TOTSALPRICE) > 0,
    )
    .map((r) => ({
      property: String(r.SITE_ADDRESS),
      price: Number(r.TOTSALPRICE),
      units: Number(r.TOTUNITS),
      date: new Date(Number(r.SALE_DATE)).toISOString().slice(0, 10),
      recorded: true,
      source: "Wake County · " + r.REID,
      url: query(`REID = '${r.REID}'`, "1"),
    }));
}
// One workbook for all markets. Keep only property attributes and release workbook memory.
async function portfolio() {
  const response = await download(hud);
  const bytes = await response.arrayBuffer();
  return new Promise<{
    properties: Map<string, MarketProspect[]>;
    date: string;
  }>((resolve, reject) => {
    const worker = new Worker(new URL("./hud.mjs", import.meta.url), {
      workerData: {
        bytes,
        markets,
        hud,
        date: response.headers.get("last-modified"),
      },
      transferList: [bytes],
    });
    const timer = setTimeout(() => {
      reject(Error("Directory timeout"));
      void worker.terminate();
    }, 6000);
    worker.once("message", resolve);
    worker.once("error", reject);
    worker.once("exit", () => {
      clearTimeout(timer);
      reject(Error("Worker ended without results"));
    });
  });
}
let shared: Promise<Awaited<ReturnType<typeof portfolio>>> | undefined;
let expiry = 0;
export async function prospects(city: City) {
  if (!shared || Date.now() > expiry) {
    expiry = Date.now() + 6 * 3600000;
    shared = portfolio().catch((e) => {
      expiry = Date.now() + 300000;
      throw e;
    });
  }
  const { properties, date } = await shared;
  return { leads: properties.get(city) ?? [], date };
}
