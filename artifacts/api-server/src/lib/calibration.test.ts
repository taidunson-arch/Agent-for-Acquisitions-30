import test from "node:test";
import assert from "node:assert/strict";
import { annualSigma } from "./calibration";
const series = new Map(
  [1, 2, 4, 7, 11, 16].map((n, i) => [`${2020 + i}-01-01`, n]),
);
test("same-month changes, unit conversion, future exclusion and staleness", () => {
  const s = new Map(series);
  s.set("2025-02-01", 99);
  const now = Date.parse("2025-01-30");
  const r = annualSigma(s, "rate", now);
  assert.equal(r.count, 5);
  assert.equal(r.sigma, 158.11);
  assert.equal(r.usable, true);
  assert.equal(annualSigma(s, "vacancy", now).sigma, 1.58);
  assert.equal(
    annualSigma(series, "rate", Date.parse("2026-01-01")).usable,
    false,
  );
});
test("rejects short or disconnected history instead of making up annual observations", () => {
  const s = new Map(series);
  s.delete("2021-01-01");
  s.set("2018-01-01", 1);
  assert.throws(() => annualSigma(s, "rent"));
});
