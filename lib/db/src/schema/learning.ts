import { pgTable, text, jsonb, timestamp } from "drizzle-orm/pg-core";
import { dealsTable } from "./acquisitions";
export const learningTable = pgTable("learning_history", {
  id: text("id").primaryKey(),
  dealId: text("deal_id").references(() => dealsTable.id, {
    onDelete: "cascade",
  }),
  kind: text("kind").notNull(),
  at: timestamp("at", { withTimezone: true }).defaultNow().notNull(),
  record: jsonb("record").notNull(),
});
