import { Router, type RequestHandler } from "express";
import { clerkClient, getAuth } from "@clerk/express";
import { randomUUID } from "node:crypto";
import { and, eq, desc, count, isNull, or, sql } from "drizzle-orm";
import {
  db,
  members,
  activity,
  reviews,
  dealsTable,
  learningTable,
  buyBoxesTable,
  dealDocumentsTable,
} from "@workspace/db";
import {
  SetMembershipBody,
  RecordReadinessBody,
  GetOperationsResponse,
} from "@workspace/api-zod";
import {
  principal,
  scope,
  inFirm,
  roles,
  permits,
  type Role,
} from "../lib/access";

// Cache only an already-bound verified address for this session. Neither
// membership nor permission results are cached, including on cache hits.
const verified = new Map<string, { email: string; until: number }>();
export async function sessionMember(
  userId: string,
  sessionId: string | null,
  lookup: () => Promise<string | null>,
) {
  const key = JSON.stringify([userId, sessionId]);
  const hit = sessionId ? verified.get(key) : undefined;
  if (hit && hit.until > Date.now()) {
    return resolveMember(userId, hit.email, false);
  }
  const email = await lookup();
  if (!email) return undefined;
  const member = await resolveMember(userId, email);
  if (sessionId && member) {
    if (verified.size >= 500) verified.delete(verified.keys().next().value!);
    verified.set(key, { email, until: Date.now() + 15000 });
  }
  return member;
}
export const authenticate: RequestHandler = async (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  const { userId, sessionId } = getAuth(req);
  if (!userId) {
    res.status(401).json({ error: "Please sign in." });
    return;
  }
  const member = await sessionMember(userId, sessionId, async () => {
    const u = await clerkClient.users.getUser(userId);
    const address = u.primaryEmailAddress;
    return address?.verification?.status === "verified"
      ? address.emailAddress
      : null;
  });
  if (member === undefined) {
    res.status(403).json({ error: "Verify your primary email to continue." });
    return;
  }
  if (!member) {
    res.status(403).json({ error: "Ask your firm administrator for access." });
    return;
  }
  scope.run(member, next);
};
export async function resolveMember(
  userId: string,
  verifiedEmail: string,
  allowBinding = true,
) {
  const email = verifiedEmail.toLowerCase();
  const [entry] = await db
    .select()
    .from(members)
    .where(eq(members.email, email));
  if (
    !entry ||
    (entry.userId && entry.userId !== userId) ||
    !roles.includes(entry.role as Role)
  ) {
    return null;
  }
  if (!entry.userId) {
    if (!allowBinding) return null;
    const ok = await db.transaction(async (tx) => {
      const [bound] = await tx
        .update(members)
        .set({ userId, updatedAt: new Date() })
        .where(
          and(
            eq(members.id, entry.id),
            eq(members.role, entry.role),
            or(isNull(members.userId), eq(members.userId, userId)),
          ),
        )
        .returning();
      if (!bound) return false;
      await tx.insert(activity).values({
        id: randomUUID(),
        firm: entry.firm,
        actor: userId,
        role: entry.role,
        action: "Account activated",
        details: entry.id,
        status: 200,
      });
      return true;
    });
    if (!ok) {
      return null;
    }
  }
  return { actor: userId, email, firm: entry.firm, role: entry.role as Role };
}
function fieldNames(body: Record<string, unknown> | undefined) {
  const out: string[] = [];
  function walk(item: unknown, path: string) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return;
    for (const [k, v] of Object.entries(item)) {
      if (out.length >= 30 || !/^\w{1,40}$/.test(k)) continue;
      if (v && typeof v === "object" && !Array.isArray(v) && path.length < 50)
        walk(v, path + k + ".");
      else out.push(path + k);
    }
  }
  walk(body, "");
  return out.join(", ");
}
export const enforce: RequestHandler = async (req, res, next) => {
  const { firm, actor, role } = principal();
  const path = req.path.replace(/\/$/, "");
  const read = ["GET", "HEAD"].includes(req.method);
  const admin = /^\/operations(?:\/|$)/i.test(path);
  const allowed = admin
    ? role === "admin"
    : permits(role, req.method, path.toLowerCase(), req.body);
  const track =
    !allowed ||
    !read ||
    /\/(export|documents)\/|^\/deals\/[^/]+(?:\/review)?$|^\/committee\//.test(path);
  if (track) {
    const id = randomUUID();
    let details = fieldNames(req.body);
    const edit = /^\/deals\/([^/]+)$/i.exec(path);
    if (edit && req.method === "PATCH" && allowed) {
      const [prior] = await db
        .select({
          assumptions: dealsTable.assumptions,
          stage: dealsTable.stage,
        })
        .from(dealsTable)
        .where(inFirm(dealsTable, eq(dealsTable.id, edit[1])));
      if (prior) {
        const changes: string[] = [];
        for (const [field, old] of Object.entries(prior.assumptions)) {
          const value = req.body?.assumptions?.[field];
          if (
            typeof value === "number" &&
            typeof old === "number" &&
            value !== old
          )
            changes.push(`${field}: ${old} → ${value}`);
        }
        if (
          typeof req.body?.stage === "string" &&
          /^[a-z_]{1,25}$/.test(req.body.stage) &&
          prior.stage !== req.body.stage
        )
          changes.push(`stage: ${prior.stage} → ${req.body.stage}`);
        if (changes.length)
          details = changes.join("; ") + " · fields: " + details;
      }
    }
    // Combine the mandatory activity receipt and ownership lookup. Never
    // release protected data, or start a write, without a durable receipt.
    const resource = /^\/deals\/([a-z0-9_-]+)(?:\/|$)/i.exec(path)?.[1];
    const check =
      allowed && resource && !(resource === "compare" && req.method === "POST");
    const [receipt] = await db
      .insert(activity)
      .values({
        id,
        firm,
        actor,
        role,
        action: `${req.method} ${path.slice(0, 180)}`,
        details,
        status: 0,
      })
      .returning({
        exists: check
          ? sql<boolean>`exists(select 1 from ${dealsTable} where ${inFirm(dealsTable, eq(dealsTable.id, resource!))})`
          : sql<boolean>`true`,
      });
    if (check)
      res.locals.trackedDeal = { id: resource, exists: receipt.exists };
    const original = res.json.bind(res);
    res.json = (body) => {
      if (
        res.statusCode < 300 &&
        body &&
        typeof body === "object" &&
        typeof body.id === "string" &&
        /^[a-zA-Z0-9_-]{1,90}$/.test(body.id)
      )
        details = `${body.id} · ${details}`;
      return original(body);
    };
    let recorded = false;
    const finish = () => {
      if (recorded) return;
      recorded = true;
      void db
        .update(activity)
        .set({ status: res.writableFinished ? (res.locals.reviewFailure ?? res.statusCode) : 499, details })
        .where(and(eq(activity.firm, firm), eq(activity.id, id)))
        .catch(() => req.log.error("Could not finalize activity status"));
    };
    res.once("finish", finish);
    res.once("close", finish);
  }
  if (!allowed) {
    res
      .status(403)
      .json({ error: "Your role does not permit this operation." });
    return;
  }
  if (!read) {
    if (req.get("sec-fetch-site") === "cross-site") {
      res.status(403).json({ error: "Use the portfolio workbench." });
      return;
    }
    const box =
      path.toLowerCase() === "/intake/commit"
        ? req.body?.deal?.buyBoxId
        : req.body?.buyBoxId;
    if (box != null) {
      const [found] =
        typeof box === "string"
          ? await db
              .select({ id: buyBoxesTable.id })
              .from(buyBoxesTable)
              .where(inFirm(buyBoxesTable, eq(buyBoxesTable.id, box)))
          : [];
      if (!found) {
        res.status(400).json({ error: "Unknown policy." });
        return;
      }
    }
  }
  next();
};
const router = Router();
router.get("/access", (_req, res) => {
  res.json(principal());
});
router.use(enforce);
router.use("/deals/:id", async (req, res, next) => {
  if (
    req.params.id === "compare" &&
    req.method === "POST" &&
    req.path === "/"
  ) {
    next();
    return;
  }
  const receipt = res.locals.trackedDeal;
  if (receipt?.id === req.params.id) {
    if (!receipt.exists) res.status(404).json({ error: "Deal not found." });
    else next();
    return;
  }
  const [deal] = await db
    .select({ id: dealsTable.id })
    .from(dealsTable)
    .where(inFirm(dealsTable, eq(dealsTable.id, req.params.id)));
  if (!deal) {
    res.status(404).json({ error: "Deal not found." });
    return;
  }
  next();
});
router.use("/operations", (_req, res, next) => {
  if (principal().role !== "admin") {
    res.sendStatus(403);
    return;
  }
  next();
});
router.get("/operations", async (req, res) => {
  const page = Number(req.query.page ?? 0);
  if (!Number.isSafeInteger(page) || page < 0 || page > 1e6) {
    res.status(400).json({ error: "Invalid page" });
    return;
  }
  const [team, events, checks, [d], [docs], [signed]] = await Promise.all([
    db.select().from(members).where(inFirm(members)).orderBy(members.email),
    db
      .select()
      .from(activity)
      .where(inFirm(activity))
      .orderBy(desc(activity.at), desc(activity.id))
      .limit(31)
      .offset(page * 30),
    db.select().from(reviews).where(inFirm(reviews)),
    db.select({ n: count() }).from(dealsTable).where(inFirm(dealsTable)),
    db
      .select({ n: count() })
      .from(dealDocumentsTable)
      .where(inFirm(dealDocumentsTable)),
    db
      .select({ n: count() })
      .from(learningTable)
      .where(inFirm(learningTable, eq(learningTable.kind, "committee"))),
  ]);
  res.json(
    GetOperationsResponse.parse({
      members: team.map((m) => ({
        ...m,
        actor: m.userId ?? "",
        updatedAt: m.updatedAt.toISOString(),
      })),
      activity: events
        .slice(0, 30)
        .map((e) => ({ ...e, at: e.at.toISOString() })),
      checks: checks.map((c) => ({ ...c, at: c.at.toISOString() })),
      more: events.length > 30,
      deals: d.n,
      documents: docs.n,
      signed: signed.n,
    }),
  );
});
router.post("/operations/member", async (req, res) => {
  const input = SetMembershipBody.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ error: "Check email and role." });
    return;
  }
  const p = principal(),
    email = input.data.email.toLowerCase(),
    role = input.data.role;
  if (email === p.email) {
    res.status(409).json({ error: "You cannot change your own assignment." });
    return;
  }
  const ok = await db.transaction(async (tx) => {
    const [caller] = await tx
      .select()
      .from(members)
      .where(inFirm(members, eq(members.userId, p.actor)))
      .for("update");
    if (caller?.role !== "admin") return false;
    const [old] = await tx
      .select()
      .from(members)
      .where(inFirm(members, eq(members.email, email)))
      .for("update");
    const id = old?.id ?? randomUUID();
    if (old)
      await tx
        .update(members)
        .set({ role, updatedAt: new Date() })
        .where(inFirm(members, eq(members.id, id)));
    else {
      if (role === "removed") return false;
      const added = await tx
        .insert(members)
        .values({ id, firm: p.firm, email, role })
        .onConflictDoNothing()
        .returning();
      if (!added.length) return false;
    }
    await tx
      .delete(reviews)
      .where(
        inFirm(
          reviews,
          or(eq(reviews.step, "access"), eq(reviews.step, "approval")),
        ),
      );
    await tx.insert(activity).values({
      id: randomUUID(),
      firm: p.firm,
      actor: p.actor,
      role: p.role,
      action: "Membership changed",
      details: `${email}: ${old?.role ?? "new"} → ${role}`,
      status: 200,
    });
    return true;
  });
  if (!ok) {
    res
      .status(409)
      .json({ error: "Assignment unavailable. Check the account or refresh." });
    return;
  }
  res.json({ saved: true });
});
router.post("/operations/check", async (req, res) => {
  const input = RecordReadinessBody.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ error: "Check the evidence." });
    return;
  }
  const { step } = input.data,
    note = input.data.note.trim(),
    p = principal();
  await db.transaction(async (tx) => {
    if (note)
      await tx
        .insert(reviews)
        .values({ id: randomUUID(), actor: p.actor, firm: p.firm, step, note })
        .onConflictDoUpdate({
          target: [reviews.firm, reviews.step],
          set: { note, actor: p.actor, at: new Date() },
        });
    else
      await tx.delete(reviews).where(inFirm(reviews, eq(reviews.step, step)));
    await tx.insert(activity).values({
      id: randomUUID(),
      firm: p.firm,
      actor: p.actor,
      role: p.role,
      action: `Readiness · ${step}`,
      details: note ? "Evidence recorded" : "Reopened",
      status: 200,
    });
  });
  res.json({ saved: true });
});
export default router;
