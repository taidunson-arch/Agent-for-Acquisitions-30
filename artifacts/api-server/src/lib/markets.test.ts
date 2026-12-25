import test from "node:test";
import assert from "node:assert/strict";
import { cityFor } from "./marketSources";
import { latest, permits, fredRows, rentRows } from "./markets";

test("explicit states prevent market mismatches", () => {
  assert.equal(cityFor("Raleigh-Durham, NC"), "raleigh");
  assert.equal(cityFor("Columbus, GA"), undefined);
  assert.equal(cityFor("Tampa, FL"), "tampa");
  assert.equal(cityFor("Nashville, TN"), "nashville");
});
test("missing rate observations and wrong headers cannot turn into quotes", () => {
  const s = fredRows(
    "observation_date,DGS10\n2020-03-03,1.02\n2020-03-04,.\n2020-03-05,",
    "DGS10",
  );
  assert.deepEqual(latest(s, 10), {
    date: "2020-03-03",
    value: 1.02,
    prior: null,
    stale: true,
  });
  assert.throws(() => fredRows("observation_date,SOFR", "DGS10"));
});
test("rent YoY matches same metro and calendar month across leap years", () => {
  const csv =
    'RegionID,SizeRank,RegionName,RegionType,StateName,2020-02-29,2021-02-28\n1,2,"Columbus, GA",msa,GA,700,810\n2,3,"Columbus, OH",msa,OH,1050,1080';
  const s = latest(rentRows(csv, "Columbus, OH"), 100);
  assert.equal(s.value, 1080);
  assert.equal(s.prior, 1050);
  assert.throws(() => latest(rentRows(csv, "Tampa, FL"), 100));
});
test("supply subtracts single-family units over exactly twelve complete months", () => {
  const total = new Map<string, number>(),
    single = new Map<string, number>();
  for (let i = 0; i < 24; i++) {
    const d = new Date(Date.UTC(2020, i, 1)).toISOString().slice(0, 10);
    total.set(d, i < 12 ? 150 : 200);
    single.set(d, 100);
  }
  const p = latest(permits(total, single), 100);
  assert.equal(p.value, 1200);
  assert.equal(p.prior, 600);
  single.delete("2021-09-01");
  assert.ok(!permits(total, single).has("2021-12-01"));
});
