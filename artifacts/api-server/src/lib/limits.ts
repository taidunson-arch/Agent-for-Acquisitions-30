import { db, aiReservations as leases } from "@workspace/db";
import { sql, eq, and } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { principal, owned, inFirm } from "./access";

// Serialize admission only; never hold a pool connection while the provider runs.
export async function reserve(kind: "review" | "intake", job?: string) {
  const { actor, firm } = principal();
  const id = randomUUID();
  const held = await db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${JSON.stringify([firm, kind])},0))`,
    );
    const group = inFirm(leases, eq(leases.kind, kind));
    await tx.delete(leases).where(and(group, sql`${leases.expires}<=now()`));
    const rows = await tx
      .select({ actor: leases.actor, job: leases.job })
      .from(leases)
      .where(group);
    const limit = kind === "review" ? 12 : 6;
    if (
      rows.length >= limit ||
      rows.filter((r) => r.actor === actor).length >= limit / 2 ||
      (job && rows.some((r) => r.job === job))
    )
      return false;
    await tx
      .insert(leases)
      .values(
        owned({
          id,
          actor,
          kind,
          job,
          expires:
            kind === "review"
              ? sql`now()+interval '60 seconds'`
              : sql`now()+interval '90 seconds'`,
        }),
      );
    return true;
  });
  if (!held) return null;
  return async () => {
    const where = inFirm(leases, eq(leases.id, id));
    if (kind === "review")
      await db.update(leases).set({ job: null }).where(where);
    else await db.delete(leases).where(where);
  };
}
