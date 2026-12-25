import type {
  BrokerExtract as Doc,
  DealAssumptions as A,
  DealDetail,
  DealCreateInput,
  OperatingPlan,
} from "@workspace/api-client-react";
export const fields = {
  askingPrice: "Asking price $",
  units: "Units",
  totalSqft: "Rentable SF",
  currentRent: "In-place $/mo",
  marketRent: "Market $/mo",
  vacancyPct: "Vacancy %",
  opexRatioPct: "OpEx ratio %",
  hardCosts: "Other hard costs $",
  exitCapPct: "Exit cap %",
  holdYears: "Hold years",
  ratePct: "Loan rate %",
  ltcPct: "LTC %",
};
export type Field = keyof typeof fields;
export type Draft = {
  deal: DealCreateInput;
  origin: Partial<Record<Field, string>>;
  leases: OperatingPlan["rentRoll"];
  costs: OperatingPlan["expenses"];
  useLeases: boolean;
  useCosts: boolean;
  requests: string[];
};
export function prepare(
  docs: Doc[],
  defaults: A,
  existing?: DealDetail,
): Draft {
  const a = { ...(existing?.assumptions ?? defaults) };
  const om = docs.find((d) => d.docType === "om"),
    rr = docs.find((d) => d.docType === "rent_roll"),
    t = docs.find((d) => d.docType === "t12");
  const origin: Draft["origin"] = {};
  const requests: string[] = [];
  const add = (priority: number, msg: string) =>
    requests.push(`P${priority} · ${msg.slice(0, 535)}`);
  if (!existing)
    Object.assign(a, {
      askingPrice: 0,
      units: 0,
      totalSqft: 0,
      currentRent: 0,
      marketRent: 0,
      hardCosts: 0,
      landOrArvValue: 0,
    });
  const assign = (
    field: Field,
    key: keyof Doc,
    ordered: (Doc | undefined)[],
  ) => {
    const found = ordered.find((d) => typeof d?.[key] === "number");
    if (!found) return;
    a[field] = Number(found[key]);
    origin[field] = found.docType.replace("_", " ").toUpperCase();
  };
  assign("askingPrice", "extractedAskingPrice", [om]);
  assign("units", "extractedUnits", [rr, om, t]);
  assign("totalSqft", "totalSqft", [om, rr]);
  assign("currentRent", "extractedInPlaceRent", [rr, om]);
  assign("marketRent", "extractedMarketRent", [rr, om]);
  assign("vacancyPct", "extractedVacancyPct", [t, om]);
  assign("opexRatioPct", "extractedOpexRatioPct", [t, om]);
  const deal: DealCreateInput = {
    dealName: existing?.dealName || om?.dealName || "",
    address: existing?.address || om?.address || "",
    market: existing?.market || om?.market || "",
    strategy: existing?.strategy ?? "value_add",
    assetType: existing?.assetType ?? "multifamily",
    assumptions: a,
  };
  const present = (type: string) =>
    docs.some((d) => d.docType === type) ||
    existing?.documents.some((d) => d.docType === type);
  if (!present("om"))
    add(2, "Provide the offering memorandum and documented pricing guidance.");
  if (!present("rent_roll"))
    add(
      1,
      "Provide a dated rent roll with every unit, contract rent, vacancy and rollover timing.",
    );
  if (!present("t12"))
    add(
      1,
      "Provide a trailing twelve-month operating statement with monthly line items and NOI.",
    );
  if (!origin.askingPrice)
    add(1, "Confirm the seller’s asking price in writing.");
  if (!origin.units)
    add(1, "Confirm legal unit count against occupancy records.");
  if (!origin.totalSqft)
    add(2, "Confirm rentable area using a unit mix and floor plans.");
  if (!origin.currentRent || !origin.marketRent)
    add(
      1,
      "Provide actual collected and comparable market rents by unit type.",
    );
  if (rr && !rr.leases.length)
    add(
      1,
      "Supply a machine-readable, unit-level rent schedule. No lease rows could be mapped.",
    );
  if (t && !t.costs.length)
    add(
      1,
      "Provide itemized operating costs. No expense rows could be mapped.",
    );
  if (t && t.extractedTrailingNoi == null)
    add(1, "Provide the reported trailing NOI and supporting general ledger.");
  const sources = [
    ...docs,
    ...(existing?.documents ?? []).filter(
      (x) => !docs.some((d) => d.docType === x.docType),
    ),
  ];
  for (const [k, label, tolerance] of [
    ["extractedUnits", "unit count", 0],
    ["extractedInPlaceRent", "in-place rent", 0.025],
    ["extractedTrailingNoi", "trailing NOI", 0.03],
    ["extractedOpexRatioPct", "operating expense ratio", 0.04],
  ] as const) {
    const values = sources
      .filter((x) => x[k] != null)
      .filter(
        (x, i, list) => list.findIndex((y) => y.docType === x.docType) === i,
      );
    if (
      values.length > 1 &&
      values.some(
        (d) =>
          Math.abs(d[k]! - values[0][k]!) > Math.abs(values[0][k]!) * tolerance,
      )
    )
      add(
        1,
        `Reconcile ${label}: ${values.map((v) => `${v.docType.toUpperCase()} ${v[k]}`).join(" vs ")}. Provide a signed bridge.`,
      );
  }
  for (const doc of docs)
    for (const flag of doc.redFlags)
      add(
        doc.parsedByAi &&
          !/duplicate|incomplete|omitted|differ|conflict|missing/i.test(flag)
          ? 2
          : 1,
        `${doc.docType.toUpperCase()} · ${flag}`,
      );
  const leases =
    rr?.leases.map((l, i) => ({
      ...l,
      market: l.market ?? 0,
      start: l.start ?? (l.rent === 0 ? 1 : 1 + (i % 12)),
      pace: l.count,
      downtime: 0,
      budget: 0,
    })) ?? [];
  const costs =
    t?.costs.map((c) => ({
      ...c,
      trailing: c.annualCost,
      growthPct: a.opexGrowthPct,
    })) ?? [];
  if (rr?.leases.some((l) => !l.start))
    add(
      2,
      "Supply lease expirations and a renewal schedule; missing start months are provisional.",
    );
  if (rr?.leases.some((l) => !l.market))
    add(
      2,
      "Confirm unit-specific market rents; missing market rents use the headline value.",
    );
  if (leases.some((l) => !l.rent))
    add(
      2,
      "Verify vacant unit availability and avoid duplicating vacancy in the economic allowance.",
    );
  add(
    2,
    "Provide current tax bills, reassessment guidance and an insurance quote.",
  );
  add(
    2,
    "Provide the renovation scope, turn budgets and downtime assumptions.",
  );
  add(3, "Confirm lender sizing, rate, fees and terms with a written quote.");
  return {
    deal,
    origin,
    leases,
    costs,
    useLeases: !a.operatingPlan && leases.length > 0 && !rr?.redFlags.length,
    useCosts: !a.operatingPlan && costs.length > 0 && !t?.redFlags.length,
    requests: [...new Set(requests)].sort().slice(0, 60),
  };
}
export function finalAssumptions(d: Draft): A {
  const a = d.deal.assumptions;
  if (!d.useLeases && !d.useCosts) return a;
  const rentRoll = d.useLeases
    ? d.leases.map((l) => ({
        ...l,
        market: l.market === 0 ? a.marketRent : l.market,
      }))
    : (a.operatingPlan?.rentRoll ?? [
        {
          label: "Provisional average",
          count: a.units,
          rent: a.currentRent,
          market: a.marketRent,
          start: 13,
          pace: Math.ceil(a.units / 12),
          downtime: 0,
          budget: 0,
        },
      ]);
  const annualCost = Math.round(
    (a.currentRent *
      a.units *
      12 *
      (1 - (a.vacancyPct + a.concessionsPct) / 100) *
      (1 + a.ancillaryPct / 100) *
      a.opexRatioPct) /
      100,
  );
  const expenses = d.useCosts
    ? d.costs
    : (a.operatingPlan?.expenses ?? [
        { label: "Provisional OpEx", annualCost, growthPct: a.opexGrowthPct },
      ]);
  return { ...a, operatingPlan: { enabled: true, rentRoll, expenses } };
}
