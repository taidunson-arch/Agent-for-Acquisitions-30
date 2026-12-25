import {inFirm,owned,principal} from '../lib/access';
import { Router } from "express";
import { eq, desc } from "drizzle-orm";
import { randomUUID, createHash } from "node:crypto";
import {
  db,
  dealsTable,
  buyBoxesTable,
  executionTable,
  learningTable,
  dealDocumentsTable,
  type BuyBoxRow,
  type DealRow,
} from "@workspace/db";
import {
  GetLearningResponse,
  GetCalibrationResponse,
  RecordDecisionBody,
  RecordDecisionResponse,
  RecordEvidenceBody,
  RecordEvidenceResponse,
  PublishPolicyVersionBody,
  PublishPolicyVersionResponse,
  type BrokerClaim,
  type ActualYear,
} from "@workspace/api-zod";
import { calibration } from "../lib/calibration";
import { markets, type City } from "../lib/marketSources";
import { resolveBuyBox } from "./buyBox";
import { candidate } from "../lib/strategy";
import { runCoreDcf } from "../lib/underwritingEngine";
import { effectiveRents } from "../lib/monthly";
const router = Router();
const docs = dealDocumentsTable;
const columns = {
  id: docs.id,
  dealId: docs.dealId,
  kind: docs.docType,
  fileName: docs.fileName,
  NOI: docs.extractedTrailingNoi,
  Rent: docs.extractedInPlaceRent,
  Units: docs.extractedUnits,
};
type Doc = {
  id: string;
  dealId: string;
  kind: string;
  fileName: string;
  NOI: number | null;
  Rent: number | null;
  Units: number | null;
};
const policy = (box: BuyBoxRow) => ({
  ...box,
  updatedAt: box.updatedAt.toISOString(),
});
function context(
  d: DealRow,
  b: BuyBoxRow,
  files: Doc[],
  x?: typeof executionTable.$inferSelect,
) {
  const claims: BrokerClaim[] = [];
  for (const f of files)
    for (const metric of ["NOI", "Rent", "Units"] as const) {
      const claim = f[metric];
      if (claim != null && claim > 0)
        claims.push({
          metric,
          claim,
          docId: f.id,
          kind: f.kind,
          fileName: f.fileName,
        });
    }
  const revision = createHash("sha256")
    .update(
      JSON.stringify([d, { ...b, updatedAt: undefined }, claims, x?.version]),
    )
    .digest("hex");
  return {
    id: d.id,
    name: d.dealName,
    broker: d.brokerName?.trim() ?? "",
    market: d.market,
    boxId: b.id,
    revision,
    claims,
    lockedAt: x?.lockedAt ?? "",
    actuals: (x?.plan as { actuals: ActualYear[] })?.actuals ?? [],
    baseline: x?.baseline ?? [],
  };
}
router.get("/learning/calibration/:city", async (req, res) => {
  const city = req.params.city;
  if (!Object.hasOwn(markets, city)) {
    res.status(404).json({ error: "Unsupported market" });
    return;
  }
  res.json(GetCalibrationResponse.parse(await calibration(city as City)));
});
router.get("/learning", async (_req, res) => {
  const [rows, boxes, files, execution, events] = await Promise.all([
    db.select().from(dealsTable).where(inFirm(dealsTable)),
    db.select().from(buyBoxesTable).where(inFirm(buyBoxesTable)),
    db.select(columns).from(docs).where(inFirm(docs)).orderBy(docs.id),
    db.select().from(executionTable).where(inFirm(executionTable)),
    db.select().from(learningTable).where(inFirm(learningTable)).orderBy(desc(learningTable.at)),
  ]);
  const deals = await Promise.all(
    rows.map(async (d) =>
      context(
        d,
        await resolveBuyBox(d.buyBoxId, d.strategy, boxes),
        files.filter((x) => x.dealId === d.id),
        execution.find((x) => x.dealId === d.id),
      ),
    ),
  );
  const list = (kind: string) =>
    events.filter((e) => e.kind === kind).map((e) => e.record);
  res.json(
    GetLearningResponse.parse({
      deals,
      decisions: list("decision"),
      policies: list("policy"),
      evidence: list("evidence"),
      outcomes: list("outcome"),
    }),
  );
});
const error = (status: number, message: string) => ({
  status,
  data: { error: message },
});
for (const kind of ["decision", "evidence"])
  router.post(
    kind === "decision" ? "/learning/decisions" : "/learning/evidence",
    async (req, res) => {
      const parsed = (
        kind === "decision" ? RecordDecisionBody : RecordEvidenceBody
      ).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "Check the record inputs." });
        return;
      }
      const v = parsed.data;
      const out = await db.transaction(async (tx) => {
        const [d] = await tx
          .select()
          .from(dealsTable)
          .where(inFirm(dealsTable, eq(dealsTable.id, v.dealId)))
          .for("update");
        if (!d) return error(404, "Deal not found.");
        const b = await resolveBuyBox(
          d.buyBoxId,
          d.strategy,
          await tx.select().from(buyBoxesTable).where(inFirm(buyBoxesTable)),
        );
        const files = await tx
          .select(columns)
          .from(docs)
          .where(inFirm(docs, eq(docs.dealId, d.id)))
          .orderBy(docs.id);
        const [execution] = await tx
          .select()
          .from(executionTable)
          .where(inFirm(executionTable, eq(executionTable.dealId, d.id)));
        const ctx = context(d, b, files, execution);
        if (ctx.revision !== v.revision)
          return error(
            409,
            "The source changed. Refresh and review before recording.",
          );
        const at = new Date(),
          id = randomUUID();
        const base = { at: at.toISOString(), id, name: d.dealName };
        let record;
        if ("action" in v) {
          if (!v.reason.trim() || v.price <= 0)
            return error(400, "Provide a rationale and positive test price.");
          const c = candidate(
            d,
            b,
            { delay: 0, rent: 0, exit: 0, rate: 0, discount: 0 },
            0,
          );
          const projection = runCoreDcf(
            effectiveRents({
              ...d.assumptions,
              askingPrice: v.price,
              ltcPct: Math.min(d.assumptions.ltcPct, b.maxLtcPct),
            }),
            d.strategy,
          );
          const previous = await tx
            .select({ kind: learningTable.kind })
            .from(learningTable)
            .where(inFirm(learningTable, eq(learningTable.dealId, d.id)));
          record = RecordDecisionResponse.parse({
            ...v,
            ...base,
            market: d.market,
            ask: c.ask,
            ceiling: c.ceiling,
            policy: policy(b),
            verdict: v.price <= c.ceiling ? "Within ceiling" : "Over ceiling",
            irr: projection.leveredIrrPct,
            coverage: projection.year1Dscr,
            noi: projection.year1Noi,
            multiple: projection.equityMultiple,
            knownActuals:
              ctx.actuals.length > 0 ||
              previous.some((e) => e.kind === "outcome"),
          });
        } else {
          const claim = ctx.claims.find(
            (x) => x.docId === v.docId && x.metric === v.metric,
          );
          if (
            !ctx.broker ||
            !claim ||
            !v.source.trim() ||
            (v.metric === "Units" && !Number.isInteger(v.verified))
          )
            return error(
              400,
              "Provide a named broker, matching claim and independent verification.",
            );
          record = RecordEvidenceResponse.parse({
            ...base,
            ...v,
            broker: ctx.broker,
            fileName: claim.fileName,
            claim: claim.claim,
          });
        }
        await tx
          .insert(learningTable)
          .values(owned({ id, kind, dealId: d.id, at, record }));
        return { status: 200, data: record };
      });
      res.status(out.status).json(out.data);
    },
  );
router.post("/learning/policies", async (req, res) => {
  const input = PublishPolicyVersionBody.safeParse(req.body);
  if (!input.success || !input.data.tag.trim() || !input.data.reason.trim()) {
    res
      .status(400)
      .json({ error: "Provide valid limits, version and rationale." });
    return;
  }
  const v = input.data;
  const out = await db.transaction(async (tx) => {
    const [parent] = await tx
      .select()
      .from(buyBoxesTable)
      .where(inFirm(buyBoxesTable, eq(buyBoxesTable.id, v.parentId)))
      .for("update");
    if (!parent || parent.updatedAt.toISOString() !== v.updatedAt)
      return error(409, "Policy changed. Refresh first.");
    const tag = v.tag.trim();
    const [duplicate] = await tx
      .select()
      .from(buyBoxesTable)
      .where(inFirm(buyBoxesTable, eq(buyBoxesTable.versionTag, tag)));
    if (duplicate) return error(409, "Use a unique version tag.");
    const id = "policy-" + randomUUID(),
      at = new Date();
    const [child] = await tx
      .insert(buyBoxesTable)
      .values(owned({
        ...parent,
        id,
        name: parent.name.split(" · revision ")[0] + " · revision " + tag,
        versionTag: tag,
        minLeveredIrrPct: v.irr,
        minDscr: v.dscr,
        maxLtcPct: v.ltc,
        isDefault: false,
        updatedAt: at,
      }))
      .returning();
    await tx
      .insert(learningTable)
      .values(owned({
        id,
        at,
        kind: "policy",
        record: { ...v, tag, parent: policy(parent), id, at: at.toISOString() },
      }));
    return {
      status: 200,
      data: PublishPolicyVersionResponse.parse(policy(child)),
    };
  });
  res.status(out.status).json(out.data);
});
export default router;
