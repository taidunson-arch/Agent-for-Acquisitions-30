import test from "node:test";
import assert from "node:assert/strict";
import { brokerText, direction } from "./common";
import type { ExecutionFile, DealDetail } from "@workspace/api-client-react";
const deal = {
  dealName: "Test",
  address: "Test",
  assumptions: { askingPrice: 105 },
  report: { metrics: { ceilingOffer: 100, targetOffer: 95 } },
  documents: [],
} as unknown as DealDetail;
const terms = {
  price: 105,
  credit: 10,
  carry: 0,
  assumed: 0,
  preferred: 0,
  carryRate: 5,
  carryYears: 5,
  assumedRate: 4,
  assumedYears: 5,
  amortYears: 25,
  prefRate: 9,
};
const file = {
  plan: {
    terms,
    rounds: [{ side: "Seller", terms: { ...terms, price: 90 } }],
    steps: [],
    deposit: 5,
  },
  checklist: [
    { title: "Open item", status: "open", notes: "Confidential" },
    { title: "Resolved item", status: "cleared" },
  ],
} as unknown as ExecutionFile;
test("credit cannot bypass walk-away, and counter does not exceed seller proposal", () => {
  assert.equal(direction({ file, deal }).offer, 90);
  assert.equal(brokerText(file, deal, "LOI"), "");
  assert.equal(brokerText(file, deal, "Terms"), "");
  const draft = brokerText(
    { ...file, plan: { ...file.plan, terms: { ...terms, price: 90 } } },
    deal,
    "LOI",
  );
  assert.match(draft, /NONBINDING/);
  assert.match(draft, /\$90/);
  assert.doesNotMatch(draft, /ceiling|\$100/);
});
test("diligence draft omits internal notes and resolved items", () => {
  const text = brokerText(file, deal, "Diligence");
  assert.match(text, /Open item/);
  assert.doesNotMatch(text, /Confidential|Resolved item/);
});
