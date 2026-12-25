import test from "node:test";
import assert from "node:assert/strict";
import type { DealAssumptionsRecord } from "@workspace/db";
import { allocate, partnershipIssue } from "./partnership";
const partnership = {
  preferredPct: 0,
  couponPct: 10,
  managementPct: 0,
  catchupPct: 20,
  residualLpPct: 60,
  refiYear: 0,
  refiRatePct: 6,
  refiCapPct: 5.5,
  refiLtvPct: 65,
  refiFeePct: 1,
};
const assumptions = {
  partnership,
  holdYears: 5,
  lpEquitySplitPct: 90,
  prefReturnPct: 8,
  hurdle1IrrPct: 13,
  hurdle1LpSplitPct: 80,
  hurdle2IrrPct: 18,
  hurdle2LpSplitPct: 70,
} as DealAssumptionsRecord;
function model(flows: number[], preferredPct = 0) {
  return allocate(
    { ...assumptions, partnership: { ...partnership, preferredPct } },
    flows.map((cf) => ({
      noi: cf,
      egi: cf,
      debtService: 0,
      loanPayoff: 0,
      totalUnleveredCf: cf,
    })),
    100,
    0,
    1,
  );
}
const near = (v: number, x: number) =>
  assert.ok(Math.abs(v - x) < 1e-7, `${v} vs ${x}`);
test("catch-up targets 20% of profits, excluding original capital", () => {
  const w = model([109]);
  near(w.tiers[0].totalDollars, 108);
  near(w.partnership.catchup, 1);
  near(w.gpDistributions, 11.8);
  near(w.lpDistributions, 97.2);
  near(w.lpIrrPct, 8);
  near(model([108]).partnership.catchup, 0);
  near(model([108.5]).partnership.catchup, 0.5);
  const up = model([150]);
  near(up.tiers[2].lpDollars, 4.5);
  near(up.tiers[3].lpDollars, 4.5);
  assert.ok(up.tiers[4].totalDollars > 0);
});
test("simple accrued coupon, common calls, shortfall at sale", () => {
  const w = model([-10, 2, 30], 50),
    c = w.partnership;
  near(c.rows[1].lp, -9);
  near(c.rows[1].gp, -1);
  near(c.rows[2].accrued, 8);
  near(c.shortfall, 33);
  near(c.preferredPaid, 32);
  near(w.totalDistributions, 0);
  near(c.catchup, 0);
});
test("no catch-up on a loss or return of new common calls", () => {
  const w = model([-10, 110]);
  near(w.partnership.catchup, 0);
  near(w.gpPromoteDollars, 0);
});
test("invalid timings, splits and hurdles are rejected", () => {
  assert.equal(partnershipIssue(assumptions), "");
  assert.ok(
    partnershipIssue({
      ...assumptions,
      partnership: { ...partnership, refiYear: 5 },
    }),
  );
  assert.ok(partnershipIssue({ ...assumptions, hurdle1LpSplitPct: 50 }));
  assert.ok(partnershipIssue({ ...assumptions, hurdle1IrrPct: 19 }));
});
