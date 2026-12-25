import { index, pgTable, text, jsonb, timestamp } from "drizzle-orm/pg-core";
import { dealsTable } from "./acquisitions";
export const learningTable = pgTable(
  "learning_history",
  {
    firm: text("firm").notNull().default("primary"),
    id: text("id").primaryKey(),
    dealId: text("deal_id").references(() => dealsTable.id, {
      onDelete: "cascade",
    }),
    kind: text("kind").notNull(),
    at: timestamp("at", { withTimezone: true }).defaultNow().notNull(),
    record: jsonb("record").notNull(),
  },
  (t) => [
    index("learning_history_by_firm_deal_id_at").on(t.firm, t.dealId, t.at),
  ],
);
