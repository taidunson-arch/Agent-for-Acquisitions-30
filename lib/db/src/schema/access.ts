import {
  pgTable,
  text,
  timestamp,
  integer,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
export const members = pgTable("firm_members", {
  id: text("id").primaryKey(),
  firm: text("firm").notNull(),
  email: text("email").notNull().unique(),
  userId: text("user_id").unique(),
  role: text("role").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
export const activity = pgTable(
  "firm_activity",
  {
    id: text("id").primaryKey(),
    firm: text("firm").notNull(),
    actor: text("actor").notNull(),
    role: text("role").notNull(),
    action: text("action").notNull(),
    details: text("details").notNull(),
    status: integer("status").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("activity_by_firm").on(t.firm, t.at)],
);
export const reviews = pgTable(
  "firm_readiness",
  {
    id: text("id").primaryKey(),
    firm: text("firm").notNull(),
    step: text("step").notNull(),
    actor: text("actor").notNull(),
    note: text("note").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("firm_step").on(t.firm, t.step)],
);
