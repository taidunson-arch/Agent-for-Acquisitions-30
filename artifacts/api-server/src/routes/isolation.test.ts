// Integration test: real routes under two disposable principal contexts. No production HTTP auth changes.
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto, { randomUUID } from "node:crypto";
import { once } from "node:events";
import express from "express";
import { inArray, eq } from "drizzle-orm";
import {
  db,
  aiReservations,
  dealsTable,
  dealDocumentsTable,
  activity,
  reviews,
  members,
  buyBoxesTable,
  learningTable,
} from "@workspace/db";
import access, { resolveMember, sessionMember } from "./access";
import { reviewRoutes } from "./reviews";
import acquisitions, { assembleDealDetail } from "./acquisitions";
import { scope, type Role } from "../lib/access";
const sample = {
  dealName: "Synthetic",
  address: "Synthetic",
  market: "Raleigh",
  assetType: "multifamily",
  strategy: "value_add",
  assumptions: {
    askingPrice: 1e6,
    landOrArvValue: 1e6,
    hardCosts: 0,
    softCostsPct: 0,
    contingencyPct: 0,
    closingCostPct: 0,
    units: 10,
    totalSqft: 10000,
    currentRent: 1000,
    marketRent: 1000,
    vacancyPct: 0,
    concessionsPct: 0,
    opexRatioPct: 25,
    ancillaryPct: 0,
    capexReservePerUnit: 0,
    rentGrowthPct: 0,
    opexGrowthPct: 0,
    holdYears: 5,
    exitCapPct: 9,
    dispositionCostPct: 0,
    ltcPct: 50,
    maxLtvPct: 75,
    ratePct: 5,
    amortYears: 30,
    ioMonths: 60,
    minDscr: 1.25,
    minDebtYieldPct: 7,
    lpEquitySplitPct: 90,
    prefReturnPct: 8,
    hurdle1IrrPct: 12,
    hurdle1LpSplitPct: 80,
    hurdle2IrrPct: 15,
    hurdle2LpSplitPct: 70,
  },
};
test("firm isolation, lifecycle, activity and transaction rollback", async (t) => {
  const firms = ["test-" + randomUUID(), "test-" + randomUUID()];
  const [one, two] = firms;
  const servers = [] as ReturnType<ReturnType<typeof express>["listen"]>[];
  let generations = 0;
  async function as(firm: string, role: Role) {
    const app = express();
    app.use(express.json());
    app.use((_req, _res, next) =>
      scope.run(
        { actor: firm + role, firm, role, email: `${firm}@example.test` },
        next,
      ),
    );
    const mockReviews = reviewRoutes(
      assembleDealDetail,
      async (deal, input, progress) => {
        generations++;
        progress?.("Checking citations");
        if (input.question === "timeout")
          throw new DOMException("Deadline", "TimeoutError");
        return {
          asOf: deal.report.generatedAt,
          findings: [
            {
              title: "Price",
              assessment: "Check lender terms.",
              action: "Ask for quote.",
              evidence: ["Synthetic evidence"],
            },
          ],
        };
      },
    );
    app.use(access, mockReviews, acquisitions);
    app.use(((err, _req, res, next) => {
      if (err.cause?.code === "23505")
        res.status(500).json({ error: "duplicate test key" });
      else next(err);
    }) satisfies express.ErrorRequestHandler);
    const server = app.listen(0, "127.0.0.1");
    servers.push(server);
    await once(server, "listening");
    const address = server.address();
    assert(address && typeof address === "object");
    return async (
      path: string,
      method = "GET",
      body?: unknown,
      status = 200,
      stream = false,
    ) => {
      const r = await fetch(`http://127.0.0.1:${address.port}${path}`, {
        method,
        headers: {
          "content-type": "application/json",
          accept: stream ? "application/x-ndjson" : "application/json",
        },
        body: JSON.stringify(body),
      });
      const text = await r.text();
      const data = stream
        ? text
            .trim()
            .split("\n")
            .map((line) => JSON.parse(line))
        : JSON.parse(text);
      assert.equal(r.status, status, `${method} ${path} ${data?.error ?? ""}`);
      return data;
    };
  }
  try {
    const [a, b, viewer, analyst] = await Promise.all([
      as(one, "admin"),
      as(two, "admin"),
      as(one, "viewer"),
      as(one, "analyst"),
    ]);
    await db.insert(members).values(
      firms.map((firm) => ({
        id: randomUUID(),
        userId: firm + "admin",
        firm,
        email: firm + "@example.test",
        role: "admin",
      })),
    );
    const x = await a("/deals", "POST", sample, 201);
    assert.equal(x.report.metrics.year1Noi, 90000);
    const path = `/deals/${x.id}/review`;
    const data = { mode: "screening" };
    const events = await analyst(path, "POST", data, 200, true);
    assert.ok(events[0].step && !events[0].report);
    assert.deepEqual(events[1].report, await a(path, "POST", data));
    assert.equal(generations, 1);
    assert.equal((await a(path))[0].stale, false);
    await b(path, "GET", undefined, 404);
    await viewer(path, "GET", undefined, 403);
    const timeout = await a(
      path,
      "POST",
      { ...data, question: "timeout" },
      200,
      true,
    );
    assert.match(timeout.at(-1).error, /timed out/);
    assert.equal((await a(path)).length, 1);
    const docId = randomUUID();
    await db.insert(dealDocumentsTable).values({
      id: docId,
      firm: one,
      dealId: x.id,
      docType: "om",
      fileName: "test.txt",
      rawContent: "synthetic",
      summary: "test",
    });
    assert.equal((await a("/deals/" + x.id)).documents.length, 1);
    assert.equal((await a(path))[0].stale, true);
    await analyst(path, "POST", data);
    assert.deepEqual(
      (await a(path)).map((n: { stale: boolean }) => n.stale),
      [false, true],
    );
    assert.equal((await viewer("/deals")).length, 1);
    await viewer("/deals/" + x.id, "GET", undefined, 403);
    await viewer("/operations", "GET", undefined, 403);
    await analyst("/deals/" + x.id, "DELETE", undefined, 403);
    assert.equal((await b("/deals")).length, 0);
    assert.equal((await b("/learning")).deals.length, 0);
    await b("/deals/" + x.id, "GET", undefined, 404);
    await b("/deals/" + x.id + "/export/excel", "GET", undefined, 404);
    await b("/deals/" + x.id, "PATCH", { dealName: "wrong" }, 404);
    const y = await b("/deals", "POST", sample, 201);
    await b("/deals/" + y.id + "/documents/" + docId, "DELETE");
    assert.equal((await a("/deals/" + x.id)).documents.length, 1);
    await a("/operations/check", "POST", {
      step: "restore",
      note: "Synthetic evidence",
    });
    assert.equal((await a("/operations")).checks.length, 1);
    assert.equal((await b("/operations")).checks.length, 0);
    await a("/operations/member", "POST", {
      email: "test-" + one + "@example.test",
      role: "viewer",
    });
    assert.equal((await a("/operations")).members.length, 2);
    assert.equal((await b("/operations")).members.length, 1);
    await a("/deals/" + x.id, "PATCH", {
      assumptions: { ...sample.assumptions, askingPrice: 987654 },
    });
    const pending = "test-" + one + "@example.test";
    assert.equal(
      (await resolveMember(one + "member", pending))?.role,
      "viewer",
    );
    assert.equal(await resolveMember(two + "member", pending), null);
    let lookups = 0;
    const identity = () =>
      sessionMember(one + "member", "test-session", async () => {
        lookups++;
        return pending;
      });
    assert.equal((await identity())?.role, "viewer");
    assert.equal((await identity())?.role, "viewer");
    assert.equal(lookups, 1);
    await a("/operations/member", "POST", { email: pending, role: "removed" });
    assert.equal(await identity(), null);
    assert.equal(lookups, 1);
    assert.equal((await a("/deals"))[0].askingPrice, 987654);
    const execution = "/deals/" + x.id + "/execution";
    const plan = await a(execution);
    plan.checklist.forEach((c: { owner: string }, i: number) => {
      c.owner = "Owner " + i;
    });
    const edit = { ...plan, lock: false };
    const updated = await a(execution, "PUT", edit);
    assert.deepEqual(updated.checklist, plan.checklist);
    assert.equal((await a(execution)).revision, updated.revision);
    await a(execution, "PUT", edit, 409);
    assert.equal(await resolveMember(one + "member", pending), null);
    assert.equal(
      await resolveMember(one + "unknown", one + "never@example.test"),
      null,
    );
    const before = await a("/deals/" + x.id);
    await assert.rejects(
      db.transaction(async (tx) => {
        await tx.delete(dealsTable).where(eq(dealsTable.id, x.id));
        const docs = await tx
          .select()
          .from(dealDocumentsTable)
          .where(eq(dealDocumentsTable.id, docId));
        assert.equal(docs.length, 0);
        throw Error("rehearsal");
      }),
      /rehearsal/,
    );
    const restored = await a("/deals/" + x.id);
    assert.deepEqual(restored.report.metrics, before.report.metrics);
    assert.deepEqual(restored.documents, before.documents);
    assert.deepEqual(restored.checklist, before.checklist);
    const ops = await a("/operations");
    assert(
      ops.activity.some((e: { details: string }) =>
        e.details.includes("987654"),
      ),
    );
    assert(
      !ops.activity.some((e: { actor: string }) => e.actor.startsWith(two)),
    );
    // Force a real unique-key violation on the second checklist row, after the
    // deal insert. A partial save would show up in the subsequent list.
    const collision = randomUUID();
    const ids = t.mock.method(crypto, "randomUUID", () => collision);
    try {
      const failure = await a("/deals", "POST", sample, 500);
      assert.equal(failure.error, "duplicate test key");
      assert.ok(ids.mock.callCount() >= 4);
    } finally {
      ids.mock.restore();
    }
    assert.deepEqual(
      (await a("/deals")).map((row: { id: string }) => row.id),
      [x.id],
    );
    // Reject malformed values at every modeling boundary without persisting edits.
    const badInputs = [
      { vacancyPct: 250 },
      { currentRent: -500 },
      { exitCapPct: -3 },
      { vacancyPct: 90, concessionsPct: 11 },
      { holdYears: 11 },
      { ltcPct: 100 },
    ];
    for (const invalid of badInputs) {
      const assumptions = { ...sample.assumptions, ...invalid };
      await a("/deals", "POST", { ...sample, assumptions }, 400);
      await a("/deals/" + x.id, "PATCH", { assumptions }, 400);
      await a(
        "/deals/" + x.id + "/underwrite",
        "POST",
        { assumptionsOverride: assumptions },
        400,
      );
    }
    assert.deepEqual(
      (await a("/deals/" + x.id)).assumptions,
      before.assumptions,
    );
    assert.equal((await a("/deals")).length, 1);
    assert.equal(x.checklist.length, 3);
    assert.match(x.id, /^deal-[a-f0-9-]{36}$/);
    const config = {
      name: "Default",
      versionTag: "test",
      strategy: "value_add",
      minLeveredIrrPct: 15,
      minEquityMultiple: 1.8,
      minDevSpreadBps: 125,
      minDscr: 1.25,
      maxLtcPct: 70,
      isDefault: true,
      maxMarketConcentrationCount: 2,
    };
    const boxes = await Promise.all(
      ["A", "B"].map((name) =>
        a("/buy-boxes", "POST", { ...config, name }, 201),
      ),
    );
    const defaults = async () =>
      (await a("/buy-boxes")).filter(
        (v: { isDefault: boolean }) => v.isDefault,
      );
    const prior = await defaults();
    assert.equal(prior.length, 1);
    await a("/buy-boxes/missing", "PATCH", { isDefault: true }, 404);
    assert.deepEqual(await defaults(), prior);
    await Promise.all(
      boxes.map((v) => a("/buy-boxes/" + v.id, "PATCH", { isDefault: true })),
    );
    assert.equal((await defaults()).length, 1);
    const documents = ["om", "rent_roll", "t12"].map((docType) => ({
      docType,
      fileName: docType + ".txt",
      summary: "Synthetic benchmark",
      redFlags: [],
      parsedByAi: false,
      extractedUnits: 10,
      extractedInPlaceRent: 1000,
      extractedMarketRent: 1250,
      extractedTrailingNoi: 90000,
      leases: [],
      costs: [],
    }));
    const proposal = {
      ...sample,
      buyBoxId: boxes[0].id,
      assumptions: {
        ...sample.assumptions,
        askingPrice: 600000,
        marketRent: 1250,
      },
    };
    const commit = (deal: typeof proposal, docs: unknown[], status = 200) =>
      analyst(
        "/intake/commit",
        "POST",
        { deal, documents: docs, requests: [] },
        status,
      );
    await commit(
      proposal,
      [{ ...documents[0], extractedVacancyPct: 250 }],
      400,
    );
    await commit(
      {
        ...proposal,
        assumptions: { ...proposal.assumptions, currentRent: -1 },
      },
      documents,
      400,
    );
    const subject = await commit(proposal, documents);
    const other = await analyst(
      "/deals",
      "POST",
      { ...sample, market: "Tampa", assetType: "retail" },
      201,
    );
    const reviewer = await as(one, "reviewer"),
      approver = await as(one, "approver");
    const ic = "/committee/" + subject.id,
      root = "/deals/" + subject.id;
    async function approve() {
      const file = await analyst(ic);
      assert.deepEqual(file.current.blocks, []);
      let last = file.events[0]?.id ?? "";
      for (const [user, action] of [
        [analyst, "submit"],
        [reviewer, "review"],
        [approver, "approve"],
      ] as const) {
        const event = await user(ic, "POST", {
          revision: file.current.revision,
          action,
          last,
          note: "Synthetic test",
        });
        last = event.id;
      }
      return file.current.revision;
    }
    const stage = async () => {
      const rows = await analyst("/deals");
      const dashboard = await analyst("/portfolio/summary");
      const approved = dashboard.stageBreakdown.find(
        (s: { stage: string }) => s.stage === "ic_approved",
      );
      assert.equal(
        approved.count,
        rows.filter((r: { stage: string }) => r.stage === "ic_approved").length,
      );
      const row = rows.find((d: { id: string }) => d.id === subject.id);
      const detail = await analyst(root);
      assert.equal(row.stage, detail.stage);
      assert.equal(row.score, detail.report.scores.total);
      assert.equal(
        row.totalDevelopmentCost,
        detail.report.metrics.totalDevelopmentCost,
      );
      return row.stage;
    };
    const original = await approve();
    assert.equal(await stage(), "ic_approved");
    await analyst("/deals/" + other.id, "PATCH", {
      assumptions: { ...sample.assumptions, askingPrice: 5000000 },
    });
    assert.equal((await analyst(ic)).current.revision, original);
    assert.equal((await analyst(root)).stage, "ic_approved");
    assert.equal(await stage(), "ic_approved");
    await analyst("/deals/" + other.id, "PATCH", { market: sample.market });
    assert.ok(
      (await analyst(ic)).current.blocks.some((v: string) =>
        v.includes("deal count"),
      ),
    );
    assert.equal(await stage(), "due_diligence");
    await approver(root, "PATCH", { stage: "closed" }, 403);
    await analyst("/deals/" + other.id, "PATCH", { market: "Tampa" });
    await analyst(root, "PATCH", {
      assumptions: { ...proposal.assumptions, askingPrice: 599000 },
    });
    assert.equal(await stage(), "due_diligence");
    await approver(root, "PATCH", { stage: "closed" }, 403);
    const revised = await approve();
    assert.notEqual(revised, original);
    await analyst("/deals/" + other.id, "PATCH", {
      assumptions: { ...sample.assumptions, askingPrice: 420000 },
    });
    assert.equal(
      (await approver(root, "PATCH", { stage: "closed" })).stage,
      "closed",
    );
    assert.equal((await analyst(ic)).archive.length, 2);
  } finally {
    await Promise.all(
      servers.map((s) => new Promise<void>((r) => s.close(() => r()))),
    );
    for (const t of [
      aiReservations,
      learningTable,
      dealsTable,
      buyBoxesTable,
      activity,
      reviews,
      members,
    ])
      await db.delete(t).where(inArray(t.firm, firms));
  }
});
