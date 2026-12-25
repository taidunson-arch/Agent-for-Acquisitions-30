import Excel from "exceljs";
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
export async function download(url: string) {
  const r = await fetch(url, { signal: AbortSignal.timeout(13000) });
  if (!r.ok) throw Error("Source unavailable");
  return r;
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
  const file = new Excel.Workbook();
  await file.xlsx.load(await response.arrayBuffer());
  const sheet = file.worksheets[0];
  if (
    sheet.getCell("A1").text.trim() !== "property_name_text" ||
    sheet.getCell("D1").text.trim() !== "city_name_text" ||
    sheet.getCell("G1").text.trim() !== "property_id"
  )
    throw Error("Unexpected HUD columns");
  const properties = new Map<string, MarketProspect[]>();
  const seen = new Set<string>();
  sheet.eachRow((row, i) => {
    const cell = (j: number) => row.getCell(j).text.trim();
    const city = cell(4).toLowerCase();
    if (
      i === 1 ||
      !Object.hasOwn(markets, city) ||
      markets[city as City].state !== cell(5) ||
      cell(12) !== "Y" ||
      cell(13) !== "Y"
    )
      return;
    const id = cell(7),
      program = cell(11),
      name = cell(1);
    if (
      !id ||
      seen.has(id) ||
      !name ||
      !cell(2) ||
      /232|nursing|care|living|hospital|rehab center/i.test(
        program + " " + name,
      )
    )
      return;
    seen.add(id);
    const list = properties.get(city) ?? [];
    list.push({
      id,
      name,
      address: `${cell(2)}, ${markets[city as City].name}, ${cell(5)} ${cell(6)}`,
      program,
      url: hud,
    });
    properties.set(city, list);
  });
  const date = response.headers.get("last-modified");
  return {
    properties,
    date: date
      ? new Date(date).toISOString().slice(0, 10)
      : (file.modified?.toISOString().slice(0, 10) ?? ""),
  };
}
let shared: Promise<Awaited<ReturnType<typeof portfolio>>> | undefined;
let expiry = 0;
export async function prospects(city: City) {
  if (!shared || Date.now() > expiry) {
    expiry = Date.now() + 6 * 3600000;
    shared = portfolio().catch((e) => {
      shared = undefined;
      throw e;
    });
  }
  const { properties, date } = await shared;
  return { leads: properties.get(city) ?? [], date };
}
