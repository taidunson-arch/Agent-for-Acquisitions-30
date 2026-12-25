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

test("acquisition screen uses price gates, not deal files or sponsor payouts", () => {
  const text = JSON.stringify(
    resolveEvidence(
      {
        ...deal,
        report: {
          ...deal.report,
          bidAnalysis: {
            binding: "Spread",
            gates: [
              {
                name: "Yield spread",
                threshold: 125,
                unit: "bps",
                limit: 90,
                atBid: 125,
              },
            ],
          },
          portfolioChecks: [
            {
              dimension: "Concentration",
              withinLimit: true,
              note: "Count below limit",
            },
          ],
        },
      } as SavedDeal,
      "screening",
    ),
  );
  assert.match(text, /Yield spread/);
  assert.match(text, /Count below limit/);
  assert.doesNotMatch(text, /Bear|Broker.pdf|waterfall|private notes/);
});
test("debt isolates weakest coverage and financing evidence", () => {
  const sample = {
    ...deal,
    report: {
      ...deal.report,
      cashFlows: [
        { year: 1, dscr: 1.5, debtService: 40, noi: 60 },
        { year: 2, dscr: 1.2, debtService: 50, noi: 60 },
      ],
    },
  } as SavedDeal;
  const text = JSON.stringify(resolveEvidence(sample, "debt"));
  assert.match(text, /Year 2 · 1.2x/);
  assert.match(text, /No refinance modeled/);
  assert.doesNotMatch(text, /Offer model|Broker.pdf|Bear|waterfall/);
});
test("market cites saved observations and separates missing evidence from zero", () => {
  const sample = {
    ...deal,
    comps: [
      { address: "Nearby", avgRent: null, pricePerUnit: 123, source: "Seller" },
    ],
  } as unknown as SavedDeal;
  const text = JSON.stringify(resolveEvidence(sample, "market"));
  assert.match(text, /Nearby/);
  assert.match(text, /Rent unknown/);
  assert.doesNotMatch(text, /Broker.pdf|Offer model|Bear|private notes/);
  assert.match(JSON.stringify(resolveEvidence(deal, "market")), /0 on file/);
});

test("monthly work and preferred claims reach only the relevant reviews", () => {
  const sample = {
    ...deal,
    assumptions: {
      ...deal.assumptions,
      operatingPlan: {
        enabled: true,
        expenses: [
          { label: "Insurance", annualCost: 500, trailing: 300, broker: 350 },
        ],
        rentRoll: [],
      },
    },
    report: {
      ...deal.report,
      monthlyFlows: [
        { month: 1, offline: 3, renovation: 5000, noi: 25, debtService: 40 },
      ],
      waterfall: {
        ...deal.report.waterfall,
        partnership: {
          preferredCapital: 1000,
          fees: 100,
          shortfall: 150,
          catchup: 0,
          sponsorProfit: 100,
          refiNet: 0,
          rows: [
            { lp: -100, gp: -10 },
            { lp: -90, gp: -10 },
          ],
        },
      },
    },
  } as unknown as SavedDeal;
  const stress = JSON.stringify(resolveEvidence(sample, "downside"));
  assert.match(stress, /Peak offline 3/);
  assert.match(stress, /Preferred unpaid at sale \$150/);
  assert.match(stress, /Common calls after close \$100/);
  assert.doesNotMatch(stress, /Insurance/);
  const sources = JSON.stringify(resolveEvidence(sample, "sources"));
  assert.match(
    sources,
    /Insurance · T-12 \$300 · Broker \$350 · Modeled \$500/,
  );
  assert.doesNotMatch(sources, /Preferred unpaid|Common calls/);
});
