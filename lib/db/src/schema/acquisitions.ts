import {
  index, pgTable,
  text,
  integer,
  doublePrecision,
  boolean,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";

export interface DealAssumptionsRecord {
  askingPrice: number;
  landOrArvValue: number;
  hardCosts: number;
  softCostsPct: number;
  contingencyPct: number;
  closingCostPct: number;
  units: number;
  totalSqft: number;
  currentRent: number;
  marketRent: number;
  vacancyPct: number;
  concessionsPct: number;
  opexRatioPct: number;
  ancillaryPct: number;
  capexReservePerUnit: number;
  rentGrowthPct: number;
  opexGrowthPct: number;
  holdYears: number;
  exitCapPct: number;
  dispositionCostPct: number;
  ltcPct: number;
  maxLtvPct: number;
  ratePct: number;
  amortYears: number;
  ioMonths: number;
  minDscr: number;
  minDebtYieldPct: number;
  partnership?: {
    preferredPct: number;
    couponPct: number;
    catchupPct: number;
    residualLpPct: number;
    managementPct: number;
    refiYear: number;
    refiLtvPct: number;
    refiRatePct: number;
    refiCapPct: number;
    refiFeePct: number;
  };
  operatingPlan?: {
    enabled: boolean;
    rentRoll: {label:string;count:number;rent:number;market:number;start:number;pace:number;downtime:number;budget:number}[];
    expenses: {label:string;annualCost:number;growthPct:number;trailing?:number;broker?:number;reset?:number}[];
  };
  bidIrrPct?: number;
  bidMultiple?: number;
  bidDscr?: number;
  bidDebtYieldPct?: number;
  lpEquitySplitPct: number;
  prefReturnPct: number;
  hurdle1IrrPct: number;
  hurdle1LpSplitPct: number;
  hurdle2IrrPct: number;
  hurdle2LpSplitPct: number;
}

export const buyBoxesTable = pgTable("buy_boxes", {
  firm: text("firm").notNull().default("primary"),
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  versionTag: text("version_tag").notNull(),
  strategy: text("strategy").notNull(),
  minLeveredIrrPct: doublePrecision("min_levered_irr_pct").notNull(),
  minEquityMultiple: doublePrecision("min_equity_multiple").notNull(),
  minDevSpreadBps: integer("min_dev_spread_bps").notNull(),
  minDscr: doublePrecision("min_dscr").notNull(),
  maxLtcPct: doublePrecision("max_ltc_pct").notNull(),
  maxMarketConcentrationCount: integer("max_market_concentration_count")
    .notNull()
    .default(5),
  maxAssetTypeConcentrationCount: integer("max_asset_type_concentration_count")
    .notNull()
    .default(8),
  strongAdvantageScore: integer("strong_advantage_score").notNull().default(72),
  negotiateScore: integer("negotiate_score").notNull().default(52),
  isDefault: boolean("is_default").notNull().default(false),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [index("buy_boxes_by_firm").on(t.firm)]);

export const dealsTable = pgTable("deals", {
  firm: text("firm").notNull().default("primary"),
  id: text("id").primaryKey(),
  dealName: text("deal_name").notNull(),
  address: text("address").notNull(),
  market: text("market").notNull(),
  submarket: text("submarket"),
  assetType: text("asset_type").notNull(),
  strategy: text("strategy").notNull(),
  stage: text("stage").notNull().default("intake"),
  sponsorName: text("sponsor_name"),
  brokerName: text("broker_name"),
  buyBoxId: text("buy_box_id").references(() => buyBoxesTable.id, {
    onDelete: "set null",
  }),
  notes: text("notes"),
  assumptions: jsonb("assumptions").$type<DealAssumptionsRecord>().notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [index("deals_by_firm_updated_at").on(t.firm, t.updatedAt)]);

export const dealDocumentsTable = pgTable("deal_documents", {
  firm: text("firm").notNull().default("primary"),
  id: text("id").primaryKey(),
  dealId: text("deal_id")
    .notNull()
    .references(() => dealsTable.id, { onDelete: "cascade" }),
  docType: text("doc_type").notNull(),
  fileName: text("file_name").notNull(),
  rawContent: text("raw_content").notNull(),
  parsedByAi: boolean("parsed_by_ai").notNull().default(true),
  extractedUnits: integer("extracted_units"),
  extractedAskingPrice: doublePrecision("extracted_asking_price"),
  extractedInPlaceRent: doublePrecision("extracted_in_place_rent"),
  extractedMarketRent: doublePrecision("extracted_market_rent"),
  extractedTrailingNoi: doublePrecision("extracted_trailing_noi"),
  extractedOpexRatioPct: doublePrecision("extracted_opex_ratio_pct"),
  extractedVacancyPct: doublePrecision("extracted_vacancy_pct"),
  redFlags: jsonb("red_flags").$type<string[]>().notNull().default([]),
  summary: text("summary").notNull(),
  uploadedAt: timestamp("uploaded_at").notNull().defaultNow(),
}, (t) => [index("deal_documents_by_firm_deal_id").on(t.firm, t.dealId)]);

export const dealCompsTable = pgTable("deal_comps", {
  firm: text("firm").notNull().default("primary"),
  id: text("id").primaryKey(),
  dealId: text("deal_id")
    .notNull()
    .references(() => dealsTable.id, { onDelete: "cascade" }),
  address: text("address").notNull(),
  distanceMi: doublePrecision("distance_mi").notNull(),
  units: integer("units").notNull(),
  yearBuilt: integer("year_built").notNull(),
  pricePerUnit: doublePrecision("price_per_unit").notNull(),
  capRatePct: doublePrecision("cap_rate_pct").notNull(),
  avgRent: doublePrecision("avg_rent").notNull(),
  saleDate: text("sale_date").notNull(),
  source: text("source").notNull().default("Verified Comp"),
}, (t) => [index("deal_comps_by_firm_deal_id").on(t.firm, t.dealId)]);

export const ddChecklistItemsTable = pgTable("dd_checklist_items", {
  firm: text("firm").notNull().default("primary"),
  id: text("id").primaryKey(),
  dealId: text("deal_id")
    .notNull()
    .references(() => dealsTable.id, { onDelete: "cascade" }),
  category: text("category").notNull(),
  title: text("title").notNull(),
  status: text("status").notNull().default("open"),
  owner: text("owner").notNull().default("Acquisitions"),
  dueDate: text("due_date"),
  notes: text("notes"),
}, (t) => [index("dd_checklist_items_by_firm_deal_id").on(t.firm, t.dealId)]);

export type BuyBoxRow = typeof buyBoxesTable.$inferSelect;
export type DealRow = typeof dealsTable.$inferSelect;
export type DealDocumentRow = typeof dealDocumentsTable.$inferSelect;
export type DealCompRow = typeof dealCompsTable.$inferSelect;
export type DdChecklistItemRow = typeof ddChecklistItemsTable.$inferSelect;
