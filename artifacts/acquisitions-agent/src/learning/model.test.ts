import { test } from "node:test";
import assert from "node:assert/strict";
import { replay, brokerScores, errors, guidance } from "./model";
import type {
  LearningReport,
  LearningDeal,
  EvidenceRecord,
} from "@workspace/api-client-react";
test("replay never uses a later correction, a future decision or an already known outcome", () => {
  const y = (at: string, income: number) => ({
    at,
    dealId: "A",
    actuals: [{ year: 1, income, expenses: 20, reserves: 5 }],
  });
  const d = { dealId: "A", at: "2025", noi: 100 };
  const data = {
    decisions: [d, { ...d, at: "2028" }, { ...d, knownActuals: true }],
    outcomes: [y("2024", 500), y("2026", 110), y("2027", 130)],
  } as unknown as LearningReport;
  assert.equal(replay(data, "2025")[0].actual, null);
  assert.equal(replay(data, "2026").length, 2);
  assert.equal(replay(data, "2026")[0].actual, 85);
  assert.equal(replay(data, "2027")[0].meets, true);
  assert.equal(replay(data, "2027")[1].actual, null);
});
test("latest independent property metric counts once, with at least three deals for scoring", () => {
  const r = (dealId: string, at: string, claim: number) =>
    ({
      dealId,
      at,
      claim,
      broker: "Test",
      metric: "NOI",
      verified: 100,
    }) as EvidenceRecord;
  const set = [r("a", "1", 200), r("a", "2", 110), r("b", "1", 110)];
  assert.equal(brokerScores(set)[0].score, null);
  const score = brokerScores([...set, r("c", "1", 110)])[0];
  assert.equal(score.count, 3);
  assert.equal(score.score, 90);
});
test("direction and magnitude are distinct; policy review needs three properties", () => {
  const e = errors([
    [100, 110],
    [100, 90],
  ])!;
  assert.equal(e.absolute, 10);
  assert.equal(e.signed, 0);
  const deals = ["a", "b", "c"].map((id) => ({
    id,
    boxId: "b",
    baseline: [{ year: 1, noi: 100 }],
    actuals: [{ year: 1, income: 90, reserves: 0, expenses: 0 }],
  })) as unknown as LearningDeal[];
  assert.equal(guidance(deals.slice(0, 2), "b", 1.25).dscr, 1.25);
  assert.equal(guidance(deals, "b", 1.25).dscr, 1.39);
});
