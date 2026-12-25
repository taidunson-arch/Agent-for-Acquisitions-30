import test from "node:test";
import assert from "node:assert/strict";
import { readTable } from "./brokerIntake";
const parse = (text: string, docType: "rent_roll" | "t12" = "rent_roll") =>
  readTable({ text, docType, fileName: "test.csv" })!;
test("roll groups weight rent, preserve vacancies and skip totals", () => {
  const x = parse(
    "Unit\tCount\tIn-Place Rent\tMarket Rent\tStatus\n1BR\t3\t$1,200\t1400\tOccupied\n2BR\t1\t1300\t1600\tVacant\nTotal\t4\t9999",
  );
  assert.equal(x.extractedUnits, 4);
  assert.equal(x.extractedMarketRent, 1450);
  assert.equal(x.extractedInPlaceRent, 900);
  assert.equal(x.leases[1].rent, 0);
});
test("duplicate labels and blank rents need manual review", () => {
  const x = parse("Unit\tRent\nA\t1000\na\t1300\nB\t");
  assert.match(x.redFlags.join(" "), /Duplicate/);
  assert.match(x.redFlags.join(" "), /lacked/);
});
test("T12 separates income, totals, financing and capital costs, reports NOI variance", () => {
  const x = parse(
    "Category\tAnnual Cost\nRental income\t110000\nEGI\t100000\nExpenses\nTaxes\t(15000)\nInsurance\t10000\nTotal expenses\t25000\nNOI\t80000\nDebt service\t30000\nCapEx\t10000",
    "t12",
  );
  assert.equal(x.costs.length, 2);
  assert.equal(x.extractedOpexRatioPct, 25);
  assert.equal(x.extractedTrailingNoi, 80000);
  assert.match(x.redFlags.join(" "), /NOI does not match/);
});
test("expense rows sum twelve months without adding totals twice", () => {
  const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec"
    .split(" ")
    .join("\t");
  const x = parse(
    `Account\t${months}\nInsurance${"\t100".repeat(12)}\nPayroll${"\t200".repeat(12)}`,
    "t12",
  );
  assert.deepEqual(
    x.costs.map((c) => c.annualCost),
    [1200, 2400],
  );
});
for (const [kind, header] of [
  ["rent_roll", "Unit\tRent\n"],
  ["t12", "Expense\tAnnual\n"],
] as const) {
  test(`${kind}: repeated headers do not cause repeated scans of the file`, () => {
    const text = header.repeat(50000);
    const start = performance.now();
    assert.equal(parse(text, kind), undefined);
    const ms = performance.now() - start;
    assert.ok(ms < 2000, `50,000 malformed rows took ${ms.toFixed(1)}ms`);
  });
}
