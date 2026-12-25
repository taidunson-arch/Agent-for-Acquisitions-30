// Workspace operators only. No client-facing bootstrap, automatic grants or production DDL.
import { randomUUID } from "node:crypto";
import pg from "pg";
import { z } from "zod";
export async function provision(firm, email, role = "admin") {
  if (
    !/^[a-z][a-z0-9-]{1,47}$/.test(firm ?? "") ||
    !z.string().email().max(254).safeParse(email).success ||
    !["admin", "analyst", "reviewer", "approver", "viewer", "removed"].includes(
      role,
    )
  )
    throw Error("Use a firm slug and valid email address.");
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [firm]);
    const {
      rows: [target],
    } = await client.query(
      "SELECT id,firm,role FROM firm_members WHERE email=$1 FOR UPDATE",
      [email.toLowerCase()],
    );
    if (target && target.firm !== firm)
      throw Error("This account is already assigned to another firm.");
    if (target?.role === role) {
      await client.query("ROLLBACK");
      return;
    }
    if (!target && role === "removed") throw Error("Account not found.");
    if (role !== "admin") {
      const { rowCount } = await client.query(
        "SELECT id FROM firm_members WHERE firm=$1 AND role='admin' AND email<>$2",
        [firm, email.toLowerCase()],
      );
      if (!rowCount) throw Error("Assign another administrator first.");
    }
    const id = target?.id ?? randomUUID();
    if (target)
      await client.query(
        "UPDATE firm_members SET role=$1,updated_at=now() WHERE id=$2",
        [role, id],
      );
    else
      await client.query(
        "INSERT INTO firm_members(id,firm,email,role) VALUES ($1,$2,$3,$4)",
        [id, firm, email.toLowerCase(), role],
      );
    await client.query(
      "DELETE FROM firm_readiness WHERE firm=$1 AND step IN ('access','approval')",
      [firm],
    );
    await client.query(
      "INSERT INTO firm_activity(id,firm,actor,role,action,details,status) VALUES ($1,$2,$3,$4,$5,$6,200)",
      [
        randomUUID(),
        firm,
        "Workspace operator",
        "operator",
        "Membership configured",
        `${id}: ${target?.role ?? "new"} → ${role}`,
      ],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}
