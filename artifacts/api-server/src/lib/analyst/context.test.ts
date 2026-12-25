import assert from "node:assert/strict";
import test from "node:test";
import type { SavedDeal } from "../../routes/acquisitions";
import { resolveEvidence } from "./context";

const deal = {
  strategy: "value_add",
  notes: "private notes",
  assumptions: { askingPrice: 100 },
  report: {
    metrics: { targetOffer: 80, ceilingOffer: 90 },
    debtSizing: { bindingLoanAmount: 60 },
    scenarios: [{ name: "Bear" }],
    waterfall: { gpPromoteDollars: 10 },
    reconciliation: [
      { field: "Trailing NOI", omValue: "$900", t12Value: "$750" },
    ],
  },
  documents: [
    {
      docType: "om",
      fileName: "Broker.pdf",
      uploadedAt: "2026-01-01",
      summary: "Broker claim",
    },
  ],
  checklist: [{ status: "flagged", title: "Verify bills" }],
} as unknown as SavedDeal;

test("source review cites extracts, not pricing or scenarios", () => {
  const text = JSON.stringify(resolveEvidence(deal, "sources"));
  assert.match(text, /Broker.pdf/);
  assert.match(text, /Trailing NOI/);
  assert.doesNotMatch(text, /Bear|Offer model|private notes/);
});
test("missing files are not evidence of agreement", () => {
  const evidence = resolveEvidence({ ...deal, documents: [] }, "sources");
  assert.equal(Object.keys(evidence).length, 1);
  assert.match(evidence.E1, /Missing: om, rent_roll, t12/);
});
test("only committee review combines sources, downside, and diligence", () => {
  const stress = JSON.stringify(resolveEvidence(deal, "downside"));
  assert.match(stress, /Bear/);
  assert.doesNotMatch(stress, /Broker.pdf|Verify bills|private notes/);
  const brief = JSON.stringify(resolveEvidence(deal, "committee"));
  for (const item of ["Bear", "Broker.pdf", "Verify bills", "Base waterfall"])
    assert.ok(brief.includes(item));
  assert.doesNotMatch(brief, /private notes/);
});
