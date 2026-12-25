// Local benchmark only. Synthetic principals on a loopback server, not a live auth benchmark.
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { monitorEventLoopDelay } from "node:perf_hooks";
import express from "express";
import { eq } from "drizzle-orm";
import {
  db,
  pool,
  activity,
  buyBoxesTable,
  dealsTable,
  dealDocumentsTable,
  learningTable,
} from "@workspace/db";
import { scope, type Role } from "./src/lib/access";
import access from "./src/routes/access";
import acquisitions, { clearPortfolioCaches } from "./src/routes/acquisitions";
import { buildUnderwritingReport } from "./src/lib/underwritingEngine";
import assert from "node:assert/strict";
if (process.env.NODE_ENV === "production")
  throw Error("Use a disposable development database");
const firm = "bench-" + randomUUID();
let queries = 0,
  bytes = 0,
  role: Role = "analyst";
pool.on("connect", (client) => {
  // Observe pg protocol result fields without recording their values.
  const wire = (client as any).connection;
  wire.on("commandComplete", () => queries++);
  wire.on("dataRow", ({ fields }: { fields: (string | null)[] }) => {
    for (const f of fields) if (f != null) bytes += Buffer.byteLength(f);
  });
});
const app = express();
app.use(express.json());
app.use((_req, _res, next) =>
  scope.run(
    { firm, role, actor: firm + role, email: firm + "@example.test" },
    next,
  ),
);
app.use(access, acquisitions);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert(address && typeof address === "object");
async function request(path: string, data?: unknown) {
  const res = await fetch(`http://127.0.0.1:${(address as any).port}${path}`, {
    method: data ? "POST" : "GET",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
  const json = await res.json();
  assert(res.ok, JSON.stringify(json.error));
  return json;
}
async function measure(name: string, run: () => unknown) {
  const delay = monitorEventLoopDelay({ resolution: 1 });
  delay.enable();
  await sleep(10);
  delay.reset();
  await sleep(3);
  queries = bytes = 0;
  const start = performance.now();
  const value = await run();
  const ms = performance.now() - start;
  await sleep(10);
  delay.disable();
  process.stdout.write(
    `${name} ${ms.toFixed(1)}ms ${queries}sql ${bytes}B ${(delay.max / 1e6).toFixed(1)}ms-delay\n`,
  );
  return value;
}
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
function fixture(n: number, holdYears = 5, i = 0) {
  const units = n || 10;
  const assumptions = {
    ...sample.assumptions,
    units,
    holdYears,
    askingPrice: units * 50000 + i * 100,
    marketRent: 1250,
    operatingPlan: n
      ? {
          enabled: true,
          rentRoll: Array.from({ length: n }, (_, j) => ({
            label: `Unit ${j}`,
            count: 1,
            rent: 1000,
            market: 1250,
            start: 1,
            pace: 1,
            downtime: 0,
            budget: 0,
          })),
          expenses: [
            { label: "Expense", annualCost: units * 3000, growthPct: 1 },
          ],
        }
      : undefined,
  };
  return {
    ...sample,
    assumptions,
    firm,
    id: randomUUID(),
    dealName: "Synthetic " + i,
  };
}
try {
  const [box] = await db
    .insert(buyBoxesTable)
    .values({
      firm,
      id: randomUUID(),
      name: "Test",
      strategy: "value_add",
      versionTag: "1",
      minLeveredIrrPct: 15,
      minEquityMultiple: 1.8,
      minDevSpreadBps: 125,
      minDscr: 1.25,
      maxLtcPct: 70,
      maxMarketConcentrationCount: 50,
      maxAssetTypeConcentrationCount: 50,
    })
    .returning();
  for (const [n, years] of [
    [0, 5],
    [168, 5],
    [168, 10],
    [400, 10],
    [2000, 10],
  ]) {
    const deal = {
      ...fixture(n, years),
      stage: "intake",
      submarket: null,
      notes: null,
      sponsorName: null,
      brokerName: null,
      buyBoxId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    await measure(`report-${n}-${years}`, () =>
      buildUnderwritingReport({
        deal,
        buyBox: box,
        documents: [],
        allDeals: [deal],
        compsCount: 0,
      }),
    );
  }
  const deals = Array.from({ length: 25 }, (_, i) =>
    fixture(i < 5 ? 168 : 0, 5, i),
  );
  await db.insert(dealsTable).values(deals);
  for (const d of deals)
    await db
      .insert(dealDocumentsTable)
      .values(
        ["om", "rent_roll", "t12"].map((docType) => ({
          id: randomUUID(),
          dealId: d.id,
          firm,
          fileName: "fixture",
          docType,
          rawContent: "x".repeat(200000),
          summary: "Synthetic",
          parsedByAi: false,
        })),
      );
  for (const count of [0, 5]) {
    for (const d of deals.slice(0, count)) {
      const path = "/committee/" + d.id;
      const { current } = await request(path);
      assert.deepEqual(current.blocks, []);
      let last = "";
      for (const [r, action] of [
        ["analyst", "submit"],
        ["reviewer", "review"],
        ["approver", "approve"],
      ] as const) {
        role = r;
        last = (
          await request(path, {
            revision: current.revision,
            last,
            note: "Synthetic",
            action,
          })
        ).id;
      }
      role = "analyst";
    }
    for (const [name, path] of [
      ["list", "/deals"],
      ["summary", "/portfolio/summary"],
      ["detail", "/deals/" + deals[0].id],
      ["stress", "/portfolio/stress"],
    ]) {
      for (const pass of ["cold", "warm"]) {
        if (pass === "cold") clearPortfolioCaches();
        const data: any = await measure(`${count}-${name}-${pass}`, () =>
          request(
            path,
            name === "stress"
              ? { rent: 5, delay: 2, exit: 75, rate: 100, discount: 0 }
              : undefined,
          ),
        );
        if (name === "list")
          assert.equal(
            data.filter((x: any) => x.stage === "ic_approved").length,
            count,
          );
      }
    }
  }
} finally {
  server.close();
  await sleep(100);
  for (const table of [learningTable, dealsTable, buyBoxesTable, activity])
    await db.delete(table).where(eq(table.firm, firm));
  await pool.end();
}
