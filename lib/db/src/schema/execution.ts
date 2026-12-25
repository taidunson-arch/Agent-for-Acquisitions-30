import { index, pgTable, text, jsonb, integer } from "drizzle-orm/pg-core";
import { dealsTable } from "./acquisitions";
export const executionTable = pgTable(
  "deal_execution",
  {
    firm: text("firm").notNull().default("primary"),
    dealId: text("deal_id")
      .primaryKey()
      .references(() => dealsTable.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    plan: jsonb("plan").notNull(),
    baseline: jsonb("baseline").notNull(),
    lockedAt: text("locked_at").notNull(),
  },
  (t) => [index("deal_execution_by_firm_deal_id").on(t.firm, t.dealId)],
);
