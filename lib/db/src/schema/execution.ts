import { pgTable, text, jsonb, integer } from "drizzle-orm/pg-core";
import { dealsTable } from "./acquisitions";
export const executionTable = pgTable("deal_execution", {
  dealId: text("deal_id")
    .primaryKey()
    .references(() => dealsTable.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  plan: jsonb("plan").notNull(),
  baseline: jsonb("baseline").notNull(),
  lockedAt: text("locked_at").notNull(),
});
