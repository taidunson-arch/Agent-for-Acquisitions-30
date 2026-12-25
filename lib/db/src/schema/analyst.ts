import { pgTable, text, index, timestamp, jsonb } from "drizzle-orm/pg-core";
import { dealsTable } from "./acquisitions";
export const analystNotes = pgTable(
  "analyst_notes",
  {
    id: text("id").primaryKey(),
    firm: text("firm").notNull(),
    dealId: text("deal_id")
      .notNull()
      .references(() => dealsTable.id, { onDelete: "cascade" }),
    mode: text("mode").notNull(),
    focus: text("focus").notNull(),
    revision: text("revision").notNull(),
    report: jsonb("report").notNull(),
    at: timestamp("at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("analyst_by_deal").on(t.firm, t.dealId, t.at)],
);
export const aiReservations = pgTable(
  "ai_reservations",
  {
    id: text("id").primaryKey(),
    firm: text("firm").notNull(),
    actor: text("actor").notNull(),
    kind: text("kind").notNull(),
    job: text("job"),
    expires: timestamp("expires", { withTimezone: true }).notNull(),
  },
  (t) => [index("ai_expiry").on(t.firm, t.kind, t.expires)],
);
