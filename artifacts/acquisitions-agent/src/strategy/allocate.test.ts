import test from "node:test";
import assert from "node:assert/strict";
import { allocate, defaults, rank, brief } from "./allocate";
import type {
  StrategyCandidate,
  MarketIntel,
} from "@workspace/api-client-react";
const p = { ...defaults, budget: 100, limit: 100 };
function deal(id: string, equity: number, npv: number): StrategyCandidate {
  const base = {
    basis: equity,
    irr: 20,
    equity,
    npv,
    debt: 50,
    reserve: 0,
    dscr: 1.4,
    multiple: 2,
  };
  return {
    id,
    name: id,
    ask: 100,
    price: 100,
    ceiling: 120,
    flags: 0,
    monthly: false,
    market: "Raleigh, NC",
    asset: "multifamily",
    stage: "loi",
    marketLimit: 4,
    assetLimit: 4,
    hurdle: 15,
    coverage: 1.2,
    binding: "Rate",
    box: "Test",
    base,
    stress: { ...base },
  };
}
test("exact allocation beats a greedy choice without exceeding budget", () => {
  const rows = [deal("A", 60, 80), deal("B", 50, 60), deal("C", 50, 60)];
  const result = allocate(rows, p, []);
  assert.equal(result.used, 100);
  assert.equal(result.weighted, 120);
  assert.equal(result.best.length, 2);
  assert.match(brief(result, [], p), /Advance for diligence only: B, C/);
});
test("closed holdings count against limits; passed deals do not", () => {
  const a = deal("A", 60, 80),
    b = deal("B", 30, 50);
  a.stage = "closed";
  a.market = "Raleigh-Durham, NC";
  b.marketLimit = 1;
  assert.equal(allocate([a, b], p, []).used, 0);
  a.stage = "passed";
  assert.equal(allocate([a, b], p, []).used, 30);
});
test("enforces cumulative market cap and downside deficit funding", () => {
  const a = deal("A", 40, 50),
    b = deal("B", 40, 60);
  b.stress.reserve = 15;
  assert.equal(allocate([a, b], { ...p, limit: 50 }, []).used, 40);
  assert.equal(allocate([a, b], { ...p, limit: 60 }, []).used, 55);
});
test("never fund a flagged, overpriced or undercovered deal", () => {
  const a = deal("A", 10, 100);
  for (const r of [
    { ...a, flags: 1 },
    { ...a, price: 121 },
    { ...a, stress: { ...a.stress, dscr: 0.9 } },
  ])
    assert.equal(allocate([r], p, []).used, 0);
});
test("thresholds include equality, and stale data cannot score", () => {
  const data = {
    indicators: ["jobs", "rent", "population", "permits"].map((key, i) => ({
      key,
      value: i === 3 ? 110 : 101,
      prior: 100,
      stale: false,
    })),
  } as MarketIntel;
  assert.equal(rank("raleigh", data, p).score, 100);
  data.indicators[1].stale = true;
  assert.equal(rank("raleigh", data, p).score, null);
});
