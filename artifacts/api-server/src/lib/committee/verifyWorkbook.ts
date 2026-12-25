// Run offline against a trusted, extracted A.CRE v2.5 workbook. No workbook contents are stored.
import ExcelJS from "exceljs";
import assert from "node:assert/strict";
import { annual, references, benchmarks } from "./audit";
async function check(path: string) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path);
  const sheet = wb.getWorksheet("Property Returns");
  assert(sheet);
  for (const { column, years, sale, irr, multiple } of references) {
    const saved = (row: number): number => {
      const cell: ExcelJS.Cell = sheet.getCell(column + row);
      const v: unknown = cell.result ?? cell.value;
      assert(
        typeof v === "number" && Number.isFinite(v),
        `Missing cached number: ${cell.address}`,
      );
      return v;
    };
    assert.equal(saved(3), years);
    const flows = [...annual.slice(0, years), sale];
    flows.forEach((v, i) => assert.equal(saved(68 + i), v));
    assert(Math.abs(saved(67) * 100 - irr) < 1e-10);
    assert(Math.abs(saved(39) - multiple) < 1e-10);
    console.log(
      `${years} years: matched all ${flows.length} cash flows and both saved Excel outputs.`,
    );
  }
  assert(benchmarks().every((row) => row.pass));
}
check(process.argv[2]).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
