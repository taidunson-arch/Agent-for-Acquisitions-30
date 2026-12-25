// Integration test: real routes under two disposable principal contexts. No production HTTP auth changes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import express from "express";
import { inArray, eq } from "drizzle-orm";
import {
  db,
  dealsTable,
  dealDocumentsTable,
  activity,
  reviews,
  members,
  buyBoxesTable,
  learningTable,
} from "@workspace/db";
import access, { resolveMember } from "./access";
import acquisitions from "./acquisitions";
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
test("firm isolation, lifecycle, activity and transaction rollback", async () => {
  const firms = ["test-" + randomUUID(), "test-" + randomUUID()];
  const [one, two] = firms;
  const servers = [] as ReturnType<ReturnType<typeof express>["listen"]>[];
  async function as(firm: string, role: Role) {
    const app = express();
    app.use(express.json());
    app.use((_req, _res, next) =>
      scope.run(
        { actor: firm + role, firm, role, email: `${firm}@example.test` },
        next,
      ),
    );
    app.use(access, acquisitions);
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
    ) => {
      const r = await fetch(`http://127.0.0.1:${address.port}${path}`, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = JSON.parse(await r.text());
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
    await db
      .insert(members)
      .values(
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
    const docId = randomUUID();
    await db
      .insert(dealDocumentsTable)
      .values({
        id: docId,
        firm: one,
        dealId: x.id,
        docType: "om",
        fileName: "test.txt",
        rawContent: "synthetic",
        summary: "test",
      });
    assert.equal((await a("/deals/" + x.id)).documents.length, 1);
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
    await a("/operations/member", "POST", { email: pending, role: "removed" });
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
  } finally {
    await Promise.all(
      servers.map((s) => new Promise<void>((r) => s.close(() => r()))),
    );
    for (const t of [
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
