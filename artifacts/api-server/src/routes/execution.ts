import { inFirm, owned, principal } from "../lib/access";
import { randomUUID } from "node:crypto";
import { learningTable } from "@workspace/db";
import { Router } from "express";
import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import {
  db,
  dealsTable,
  buyBoxesTable,
  ddChecklistItemsTable,
  dealDocumentsTable,
  executionTable,
  type DealRow,
} from "@workspace/db";
import {
  SaveExecutionBody,
  GetExecutionResponse,
  CompareTermsBody,
  CompareTermsResponse,
  type ExecutionPlan,
  type ExecutionEdit,
} from "@workspace/api-zod";
import { resolveBuyBox } from "./buyBox";
import { compare, validTerms } from "../lib/terms";
import { effectiveRents } from "../lib/monthly";
import { runCoreDcf } from "../lib/underwritingEngine";
const router = Router();
function initial(d: DealRow): ExecutionPlan {
  return {
    terms: {
      price: d.assumptions.askingPrice,
      credit: 0,
      carry: 0,
      assumed: 0,
      preferred: 0,
      carryRate: 5,
      carryYears: 5,
      assumedRate: 4,
      assumedYears: 5,
      amortYears: 25,
      prefRate: 9,
    },
    deposit: 0,
    rounds: [],
    actuals: [],
    draft: "",
    steps: [
      "Earnest money deposited",
      "Inspection contingency",
      "Financing contingency",
      "Title & survey",
      "Earnest money non-refundable",
      "Final closing",
    ].map((title) => ({
      title,
      owner: "",
      due: "",
      done: false,
      dependency: "",
    })),
  };
}
function date(s: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  );
}
const fail = (status: number, error: string) => ({ status, body: { error } });
async function file(id: string, edit?: ExecutionEdit) {
  return db.transaction(
    async (tx) => {
      const dealQuery = tx
        .select()
        .from(dealsTable)
        .where(inFirm(dealsTable, eq(dealsTable.id, id)));
      const [d] = await (edit ? dealQuery.for("update") : dealQuery);
      if (!d) return fail(404, "Deal not found");
      const b = await resolveBuyBox(
        d.buyBoxId,
        d.strategy,
        await tx.select().from(buyBoxesTable).where(inFirm(buyBoxesTable)),
      );
      const [saved] = await tx
        .select()
        .from(executionTable)
        .where(inFirm(executionTable, eq(executionTable.dealId, id)));
      const checkQuery = tx
        .select()
        .from(ddChecklistItemsTable)
        .where(
          inFirm(ddChecklistItemsTable, eq(ddChecklistItemsTable.dealId, id)),
        )
        .orderBy(ddChecklistItemsTable.id);
      const checklist = await (edit ? checkQuery.for("update") : checkQuery);
      const docs = await tx
        .select({ id: dealDocumentsTable.id, kind: dealDocumentsTable.docType })
        .from(dealDocumentsTable)
        .where(inFirm(dealDocumentsTable, eq(dealDocumentsTable.dealId, id)))
        .orderBy(dealDocumentsTable.id);
      const stamp = (version: number, items: unknown) =>
        createHash("sha256")
          .update(
            JSON.stringify([
              version,
              d,
              { ...b, updatedAt: undefined },
              docs,
              items,
            ]),
          )
          .digest("hex");
      const version = saved?.version ?? 0;
      const current = GetExecutionResponse.parse({
        revision: stamp(version, checklist),
        plan: saved?.plan ?? initial(d),
        checklist,
        baseline: saved?.baseline ?? [],
        lockedAt: saved?.lockedAt ?? "",
      });
      if (!edit) return { status: 200, body: current };
      if (edit.revision !== current.revision)
        return fail(
          409,
          "Execution or underwriting changed. Reload before saving.",
        );
      const { plan, lock } = edit;
      if (
        !validTerms(plan.terms) ||
        plan.deposit > plan.terms.price ||
        plan.rounds.some((x) => !date(x.date) || !validTerms(x.terms))
      )
        return fail(400, "Check offer terms, dates and deposit.");
      if (
        plan.steps.some(
          (x) =>
            !x.title.trim() ||
            (x.due && !date(x.due)) ||
            (x.dependency &&
              !["om", "rent_roll", "t12"].includes(x.dependency)) ||
            (x.done &&
              (!x.owner.trim() ||
                !x.due ||
                (x.dependency && !docs.some((y) => y.kind === x.dependency)))),
        )
      )
        return fail(
          400,
          "Completed steps need a valid date, owner and any required document.",
        );
      if (
        edit.checklist.length !== checklist.length ||
        edit.checklist.some(
          (x, i) =>
            x.id !== checklist[i].id ||
            x.dealId !== id ||
            x.title !== checklist[i].title ||
            x.category !== checklist[i].category ||
            (x.dueDate && !date(x.dueDate)) ||
            x.owner.length > 150 ||
            (x.notes?.length ?? 0) > 5000,
        )
      )
        return fail(400, "Check diligence assignments and deadlines.");
      if (lock && current.lockedAt)
        return fail(409, "Baseline already locked.");
      const baseline = lock
        ? runCoreDcf(
            effectiveRents({
              ...d.assumptions,
              ltcPct: Math.min(d.assumptions.ltcPct, b.maxLtcPct),
            }),
            d.strategy,
          ).cashFlows
        : current.baseline;
      if (
        new Set(plan.actuals.map((x) => x.year)).size !== plan.actuals.length ||
        plan.actuals.some((x) => x.year > baseline.length)
      )
        return fail(400, "Enter one actual per locked hold year.");
      const lockedAt = lock ? new Date().toISOString() : current.lockedAt;
      const record = { version: version + 1, plan, baseline, lockedAt };
      await tx
        .insert(executionTable)
        .values(owned({ dealId: id, ...record }))
        .onConflictDoUpdate({ target: executionTable.dealId, set: record });
      if (
        JSON.stringify(plan.actuals) !== JSON.stringify(current.plan.actuals)
      ) {
        const at = new Date();
        await tx.insert(learningTable).values(
          owned({
            id: randomUUID(),
            dealId: id,
            at,
            kind: "outcome",
            record: { dealId: id, at: at.toISOString(), actuals: plan.actuals },
          }),
        );
      }
      const changed = edit.checklist
        .map((x, i) => ({
          ...x,
          dueDate: x.dueDate === undefined ? checklist[i].dueDate : x.dueDate,
          notes: x.notes === undefined ? checklist[i].notes : x.notes,
        }))
        .filter((x, i) => {
          const prior = checklist[i];
          return (
            x.status !== prior.status ||
            x.owner !== prior.owner ||
            x.dueDate !== prior.dueDate ||
            x.notes !== prior.notes
          );
        });
      if (changed.length) {
        const table = ddChecklistItemsTable;
        await tx.execute(sql`update ${table} set
        status = changes.status, owner = changes.owner,
        due_date = changes."dueDate", notes = changes.notes
        from jsonb_to_recordset(${JSON.stringify(changed)}::jsonb)
          as changes(id text, status text, owner text, "dueDate" text, notes text)
        where ${inFirm(table, eq(table.dealId, id))} and ${table.id}=changes.id`);
      }
      const updated = await tx
        .select()
        .from(ddChecklistItemsTable)
        .where(
          inFirm(ddChecklistItemsTable, eq(ddChecklistItemsTable.dealId, id)),
        )
        .orderBy(ddChecklistItemsTable.id);
      return {
        status: 200,
        body: GetExecutionResponse.parse({
          ...record,
          revision: stamp(record.version, updated),
          checklist: updated,
        }),
      };
    },
    edit
      ? undefined
      : { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
router.get("/deals/:id/execution", async (req, res) => {
  const r = await file(req.params.id);
  res.status(r.status).json(r.body);
});
router.put("/deals/:id/execution", async (req, res) => {
  const v = SaveExecutionBody.safeParse(req.body);
  if (!v.success) {
    res.status(400).json({ error: "Check all execution fields." });
    return;
  }
  const r = await file(req.params.id, v.data);
  res.status(r.status).json(r.body);
});
router.post("/deals/:id/terms", async (req, res) => {
  const v = CompareTermsBody.safeParse(req.body);
  if (!v.success || !validTerms(v.data)) {
    res.status(400).json({ error: "Check terms." });
    return;
  }
  const [d] = await db
    .select()
    .from(dealsTable)
    .where(inFirm(dealsTable, eq(dealsTable.id, req.params.id)));
  if (!d) {
    res.status(404).json({ error: "Deal not found" });
    return;
  }
  const b = await resolveBuyBox(
    d.buyBoxId,
    d.strategy,
    await db.select().from(buyBoxesTable).where(inFirm(buyBoxesTable)),
  );
  try {
    res.json(CompareTermsResponse.parse({ cases: compare(d, b, v.data) }));
  } catch (e) {
    if (
      e instanceof Error &&
      e.message === "Financing leaves no common equity"
    ) {
      res.status(400).json({ error: e.message });
      return;
    }
    throw e;
  }
});
export default router;
