import test from "node:test";
import assert from "node:assert/strict";
import type { CommitteeCase, CommitteeEvent } from "@workspace/api-zod";
import { allowed, fingerprint } from "./workflow";
import { benchmarks, compare } from "./audit";
import { runCoreDcf } from "../underwritingEngine";
const submit = {
    action: "submit",
    revision: "R",
    actor: "A",
  } as CommitteeEvent,
  review = { action: "review", revision: "R", actor: "B" } as CommitteeEvent;
test("separate approvals, returns, blocked and stale cases", () => {
  assert.deepEqual(allowed([], "R", "", "analyst", false), []);
  assert.deepEqual(allowed([], "R", "A", "analyst", true), ["submit"]);
  assert.deepEqual(allowed([submit], "R", "A", "reviewer", false), []);
  assert.deepEqual(allowed([submit], "R", "B", "reviewer", true), ["return"]);
  assert.deepEqual(allowed([submit], "R", "B", "reviewer", false), [
    "review",
    "return",
  ]);
  for (const actor of ["A", "B"])
    assert.deepEqual(
      allowed([review, submit], "R", actor, "approver", false),
      [],
    );
  assert.deepEqual(allowed([review, submit], "R", "C", "approver", true), [
    "return",
  ]);
  assert.deepEqual(allowed([review, submit], "R", "C", "approver", false), [
    "approve",
    "return",
  ]);
  assert.deepEqual(allowed([review, submit], "S", "C", "approver", false), []);
  assert.deepEqual(
    allowed(
      [{ ...review, action: "return" }, submit],
      "R",
      "A",
      "analyst",
      false,
    ),
    ["submit"],
  );
});
test("report timestamp and workflow stage excluded; evidence, model and policy revisions invalidate", () => {
  const file = {
    version: "1",
    deal: {
      report: { generatedAt: "a", metrics: { year1Noi: 10 } },
      stage: "underwriting",
    },
    box: { minDscr: 1 },
    sources: [],
  } as unknown as CommitteeCase;
  const stamp = fingerprint(file);
  file.deal.report.generatedAt = "b";
  file.deal.stage = "ic_approved";
  assert.equal(stamp, fingerprint(file));
  assert.notEqual(stamp, fingerprint({ ...file, version: "2" }));
  assert.notEqual(
    stamp,
    fingerprint({ ...file, box: { ...file.box, minDscr: 2 } }),
  );
  file.deal.report.metrics.year1Noi++;
  assert.notEqual(stamp, fingerprint(file));
});
test("six Excel controls; failures outside tolerance and invalid math never pass", () => {
  assert.equal(benchmarks().filter((x) => x.pass).length, 6);
  assert.equal(compare("", "", 1, 1.01, 0.005).pass, false);
  assert.equal(compare("", "", 0, NaN).pass, false);
});
// Ten units x $1,000 x 12, 25% expenses, no growth or costs. Annual $90k NOI
// capitalized at 9% returns the $1M purchase price at sale. With 50% IO debt
// the $65k coupon on $500k equals 13%, with principal returned in year five.
for (const ltcPct of [0, 50])
  test(`Golden flat annual DCF: ${ltcPct}% debt`, () => {
    const c = runCoreDcf(
      {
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
        ltcPct,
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
      "core_plus",
    );
    assert.equal(c.year1Noi, 90000);
    assert.equal(c.seniorLoan, ltcPct ? 500000 : 0);
    assert.equal(c.exitValuation, 1000000);
    assert.equal(c.unleveredIrrPct, 9);
    assert.equal(c.leveredIrrPct, ltcPct ? 13 : 9);
    assert.equal(c.equityMultiple, ltcPct ? 1.65 : 1.45);
    assert.equal(c.cashFlows[4].totalLeveredCf, ltcPct ? 565000 : 1090000);
  });
