import { inFirm, owned, principal } from "../lib/access";
import { Router, type Request } from "express";

import {
  type BuyBoxRow,
  db,
  buyBoxesTable,
  learningTable,
  dealsTable,
} from "@workspace/db";
import { eq, desc, and, inArray, sql } from "drizzle-orm";
import {
  CreateDealBody,
  GetDealResponse,
  ReadCommitteeResponse,
  SignCommitteeBody,
  PublishPolicyVersionResponse,
  type CommitteeCase,
  type CommitteeEvent,
  type EvidenceRecord,
} from "@workspace/api-zod";
import { randomUUID } from "node:crypto";
import { audit, benchmarks, sources } from "../lib/committee/audit";
import { version, fingerprint, allowed } from "../lib/committee/workflow";
import { resolveBuyBox } from "./buyBox";
import type { SavedDeal } from "./acquisitions";
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Loader = (
  id: string,
  store: Tx,
  raw: boolean,
) => Promise<SavedDeal | null>;
type Entry = { event: CommitteeEvent; snapshot?: CommitteeCase };
async function identity(_req: Request) {
  return principal();
}
async function load(tx: Tx, id: string, loader: Loader) {
  const detail = await loader(id, tx, true);
  if (!detail) return null;
  const deal = GetDealResponse.parse(detail);
  const b = await resolveBuyBox(
    deal.buyBoxId,
    deal.strategy,
    await tx.select().from(buyBoxesTable).where(inFirm(buyBoxesTable)),
  );
  const records = await tx
    .select()
    .from(learningTable)
    .where(inFirm(learningTable, eq(learningTable.dealId, id)))
    .orderBy(desc(learningTable.at), desc(learningTable.id));
  return evaluate(deal, b, records);
}

function evaluate(
  deal: CommitteeCase["deal"],
  b: BuyBoxRow,
  records: { kind: string; record: unknown }[],
) {
  const box = PublishPolicyVersionResponse.parse({
    ...b,
    updatedAt:
      b.id === "bb-fallback"
        ? "1970-01-01T00:00:00.000Z"
        : b.updatedAt.toISOString(),
  });

  const history = records
    .filter((r) => r.kind === "committee")
    .map((r) => r.record as Entry);
  const evidence = records
    .filter((r) => r.kind === "evidence")
    .map((r) => r.record as EvidenceRecord);
  const checks = audit(deal),
    gold = benchmarks(),
    rows = sources(deal, evidence),
    blocks: string[] = [];
  if (
    !CreateDealBody.shape.assumptions.safeParse(deal.assumptions).success ||
    deal.assumptions.vacancyPct + deal.assumptions.concessionsPct > 100
  )
    blocks.push("Correct invalid underwriting assumptions.");
  for (const check of deal.report.portfolioChecks)
    if (check.currentCount > check.limitCount)
      blocks.push(`${check.dimension}: exceeds buy box deal count.`);
  if (
    deal.report.computationAudit.some((x) => !x.passed) ||
    [...checks, ...gold].some((x) => !x.pass)
  )
    blocks.push("Resolve failed financial checks.");
  if (
    deal.assumptions.askingPrice > deal.report.metrics.ceilingOffer ||
    !deal.report.metrics.ceilingOffer
  )
    blocks.push("Underwrite a price within the permitted ceiling.");
  if (deal.report.verdict === "PASS")
    blocks.push("The investment screen recommends passing.");
  if (deal.checklist.some((x) => x.status === "flagged"))
    blocks.push("Resolve flagged diligence items.");
  if (
    rows.some(
      (x) => x.status === "Missing" && x.source === "Document not supplied",
    )
  )
    blocks.push("Supply the OM, rent roll and T-12.");
  for (const x of deal.report.reconciliation.filter(
    (x) => x.severity === "critical",
  )) {
    const metric = (
      {
        "Trailing NOI": "NOI",
        Units: "Units",
        "In-Place Rent": "Rent",
      } as Record<string, string>
    )[x.field];
    if (
      !metric ||
      !evidence.some(
        (e) =>
          e.metric === metric &&
          deal.documents.some((doc) => doc.id === e.docId),
      )
    )
      blocks.push(`Resolve critical discrepancy: ${x.field}.`);
  }
  const file = {
    version,
    deal,
    box,
    checks,
    benchmarks: gold,
    sources: rows,
    blocks,
  };
  const current = { ...file, revision: fingerprint(file) };
  return {
    current,
    events: history.map((h) => h.event),
    archive: history.flatMap((h) => (h.snapshot ? [h.snapshot] : [])),
  };
}
// Reuse only the two signed display grids, never the signed inputs, checks or
// verdict. The entire rebuilt case must still hash to the latest approval.
// Signing and closing always compute both grids from scratch.
export async function approvalRecords(
  tx: Pick<typeof db, "select">,
  ids: string[],
) {
  const items = new Map<string, { kind: string; record: unknown }[]>();
  if (!ids.length) return items;
  const record = learningTable.record;
  const rows = await tx
    .select({
      dealId: learningTable.dealId,
      kind: learningTable.kind,
      record: sql`case when ${learningTable.kind}='committee' then jsonb_build_object(
      'event', ${record}->'event',
      'grids',case when ${record}->'snapshot' is not null then jsonb_build_object(
        'sensitivityExitVsRent', ${record}#>'{snapshot,deal,report,sensitivityExitVsRent}',
        'sensitivityCapexVsExit', ${record}#>'{snapshot,deal,report,sensitivityCapexVsExit}') end)
      else ${record} end`,
    })
    .from(learningTable)
    .where(
      inFirm(
        learningTable,
        and(
          inArray(learningTable.dealId, ids),
          inArray(learningTable.kind, ["committee", "evidence"]),
        ),
      ),
    )
    .orderBy(desc(learningTable.at), desc(learningTable.id));
  for (const row of rows) {
    const id = row.dealId!;
    if (!items.has(id)) items.set(id, []);
    items.get(id)!.push(row);
  }
  return items;
}
type Records = { kind: string; record: unknown }[];
export function signedGrids(records: Records) {
  const events = records
    .filter((r) => r.kind === "committee")
    .map(
      (r) =>
        r.record as Entry & {
          grids?: Pick<
            CommitteeCase["deal"]["report"],
            "sensitivityExitVsRent" | "sensitivityCapexVsExit"
          >;
        },
    );
  if (events[0]?.event.action !== "approve") return;
  const grids = events.find(
    (r) =>
      r.event.action === "submit" &&
      r.event.revision === events[0].event.revision,
  )?.grids;
  return grids?.sensitivityExitVsRent && grids.sensitivityCapexVsExit
    ? grids
    : undefined;
}
export function confirmed(detail: SavedDeal, box: BuyBoxRow, records: Records) {
  const f = evaluate(GetDealResponse.parse(detail), box, records);
  return (
    !f.current.blocks.length &&
    f.events[0]?.action === "approve" &&
    f.events[0].revision === f.current.revision
  );
}
export async function closeApproved(req: Request, id: string, loader: Loader) {
  if ((await identity(req)).role !== "approver") return false;
  return db.transaction(
    async (tx) => {
      const [row] = await tx
        .select()
        .from(dealsTable)
        .where(inFirm(dealsTable, eq(dealsTable.id, id)))
        .for("update");
      if (row?.stage !== "ic_approved") return false;
      const f = await load(tx, id, loader);
      if (
        !f ||
        f.current.blocks.length > 0 ||
        f.events[0]?.action !== "approve" ||
        f.events[0].revision !== f.current.revision
      )
        return false;
      await tx
        .update(dealsTable)
        .set({ stage: "closed" })
        .where(inFirm(dealsTable, eq(dealsTable.id, id)));
      return true;
    },
    { isolationLevel: "serializable" },
  );
}
export function committee(loader: Loader) {
  const router = Router();
  router.get("/committee/:id", async (req, res) => {
    const { actor, role } = await identity(req);
    const f = await db.transaction((tx) => load(tx, req.params.id, loader), {
      isolationLevel: "repeatable read",
    });
    if (!f) {
      res.status(404).json({ error: "Missing case" });
      return;
    }
    res.set("Cache-Control", "no-store");
    res.json(
      ReadCommitteeResponse.parse({
        ...f,
        ...(["guest", "unassigned"].includes(role)
          ? {
              archive: [],
              events: f.events.map((e) => ({
                ...e,
                actor: "Restricted",
                note: "Sign in with an assigned role to read the record.",
              })),
            }
          : {}),
        role,
        allowed: ["closed", "passed"].includes(f.current.deal.stage)
          ? []
          : allowed(
              f.events,
              f.current.revision,
              actor,
              role,
              !!f.current.blocks.length,
            ),
      }),
    );
  });
  router.post("/committee/:id", async (req, res) => {
    const { actor, role } = await identity(req);
    if (!actor) {
      res.status(403).json({ error: "A verified committee role is required." });
      return;
    }
    const input = SignCommitteeBody.safeParse(req.body);
    if (!input.success || !input.data.note.trim()) {
      res.status(400).json({ error: "Explain this decision." });
      return;
    }
    const { action, revision, last, note } = input.data;
    const id = req.params.id;
    const result = await db
      .transaction(
        async (tx) => {
          const [row] = await tx
            .select()
            .from(dealsTable)
            .where(inFirm(dealsTable, eq(dealsTable.id, id)))
            .for("update");
          if (!row || ["closed", "passed"].includes(row.stage)) return null;
          const f = await load(tx, id, loader);
          if (
            !f ||
            f.current.revision !== revision ||
            (f.events[0]?.id ?? "") !== last
          )
            return null;
          if (
            !allowed(
              f.events,
              revision,
              actor,
              role,
              !!f.current.blocks.length,
            ).includes(action)
          )
            return false;
          const at = new Date(),
            event = {
              action,
              id: randomUUID(),
              revision,
              role,
              actor,
              note: note.trim(),
              at: at.toISOString(),
            };
          const entry: Entry = {
            event,
            snapshot: action === "submit" ? f.current : undefined,
          };
          await tx.insert(learningTable).values(
            owned({
              id: event.id,
              kind: "committee",
              record: entry,
              dealId: id,
              at,
            }),
          );
          await tx
            .update(dealsTable)
            .set({
              stage: action === "approve" ? "ic_approved" : "due_diligence",
            })
            .where(inFirm(dealsTable, eq(dealsTable.id, id)));
          return event;
        },
        { isolationLevel: "serializable" },
      )
      .catch((e) => {
        if ((e.cause ?? e).code === "40001") return null;
        throw e;
      });
    if (result === null)
      res
        .status(409)
        .json({ error: "The case changed. Refresh before signing." });
    else if (!result)
      res.status(403).json({ error: "Not eligible for this step." });
    else res.json(result);
  });
  return router;
}
