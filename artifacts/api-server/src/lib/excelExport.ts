import {annualExpense} from "./monthly";
import ExcelJS from "exceljs";
import type { DealRow } from "@workspace/db";
import type { buildUnderwritingReport } from "./underwritingEngine";

type ReportType = ReturnType<typeof buildUnderwritingReport>;

export async function buildExcelUnderwritingModel(
  deal: DealRow,
  report: ReportType,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Agent for Acquisitions 4.0";
  wb.created = new Date();

  const headerFill: ExcelJS.Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF16271E" },
  };
  const headerFont: Partial<ExcelJS.Font> = {
    bold: true,
    color: { argb: "FFF7F5EE" },
    name: "Calibri",
    size: 11,
  };
  const sectionFill: ExcelJS.Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFEAE6DA" },
  };
  const currencyFmt = "$#,##0;($#,##0);\"-\"";
  const pctFmt = "0.00%";
  const multFmt = "0.00\"x\"";

  // ── TAB 1: Executive Summary ──────────────────────────────────────────
  const s1 = wb.addWorksheet("Executive Summary");
  s1.columns = [
    { width: 34 },
    { width: 22 },
    { width: 4 },
    { width: 34 },
    { width: 22 },
  ];

  s1.mergeCells("A1:E1");
  const titleCell = s1.getCell("A1");
  titleCell.value = `ACQ/4.0 INSTITUTIONAL UNDERWRITING MODEL — ${deal.dealName.toUpperCase()}`;
  titleCell.fill = headerFill;
  titleCell.font = { ...headerFont, size: 13 };
  s1.getRow(1).height = 28;

  s1.getCell("A2").value = `Address: ${deal.address}, ${deal.market}`;
  s1.getCell("D2").value = `Ref: ${report.refNo} | Verdict: ${report.verdict} (${report.scores.total}/100)`;
  s1.getCell("D2").font = { bold: true };
  s1.mergeCells("A3:E3");
  s1.getCell("A3").value = report.verdictLine;
  s1.getCell("A3").alignment = { wrapText: true, vertical: "top" };
  s1.getRow(3).height = 34;

  const m = report.metrics;
  const a = deal.assumptions;

  s1.getCell("A4").value = "DEAL OVERVIEW & BASIS";
  s1.getCell("A4").fill = sectionFill;
  s1.getCell("A4").font = { bold: true };
  s1.getCell("B4").fill = sectionFill;

  s1.getCell("D4").value = "INSTITUTIONAL RETURN METRICS";
  s1.getCell("D4").fill = sectionFill;
  s1.getCell("D4").font = { bold: true };
  s1.getCell("E4").fill = sectionFill;

  const leftRows: Array<[string, number | string, string?]> = [
    ["Purchase / Land Price", a.askingPrice, currencyFmt],
    ["Closing Costs", m.closingCosts, currencyFmt],
    ["Hard Construction / Rehab Costs", m.hardCosts, currencyFmt],
    ["Soft Costs", m.softCosts, currencyFmt],
    ["Contingency", m.contingency, currencyFmt],
    ["Total Development Cost", { formula: "SUM(B5:B9)" } as unknown as number, currencyFmt],
    ["Units", a.units, "#,##0"],
    ["Cost / Unit", { formula: "B10/B11" } as unknown as number, currencyFmt],
    ["Senior Debt (Binding)", m.seniorLoan, currencyFmt],
    ["Total Equity Required", { formula: "B10-B13" } as unknown as number, currencyFmt],
  ];

  const rightRows: Array<[string, number | string, string?]> = [
    ["Levered IRR", m.leveredIrrPct / 100, pctFmt],
    ["Unlevered IRR", m.unleveredIrrPct / 100, pctFmt],
    ["Equity Multiple (EMx)", m.equityMultiple, multFmt],
    ["Going-In Cap Rate", m.goingInCapPct / 100, pctFmt],
    ["Stabilized Yield-on-Cost (YoC)", m.stabilizedYocPct / 100, pctFmt],
    ["Exit Cap Rate", m.exitCapPct / 100, pctFmt],
    ["Development Spread (YoC - Exit)", { formula: "E9-E10" } as unknown as number, pctFmt],
    ["Stabilized DSCR", m.stabilizedDscr, multFmt],
    ["Residual Land Value", m.residualLandValue, currencyFmt],
    ["Target Offer Price", m.targetOffer || "No bid", currencyFmt],
    ["Maximum Allowable Offer", m.ceilingOffer || "No bid", currencyFmt],
    ["Binding hurdle", report.bidAnalysis.binding],
  ];

  leftRows.forEach(([label, val, fmt], idx) => {
    const rowNum = 5 + idx;
    s1.getCell(`A${rowNum}`).value = label;
    s1.getCell(`B${rowNum}`).value = val as ExcelJS.CellValue;
    if (fmt) s1.getCell(`B${rowNum}`).numFmt = fmt;
    if (label.startsWith("Total")) {
      s1.getCell(`A${rowNum}`).font = { bold: true };
      s1.getCell(`B${rowNum}`).font = { bold: true };
    }
  });

  rightRows.forEach(([label, val, fmt], idx) => {
    const rowNum = 5 + idx;
    s1.getCell(`D${rowNum}`).value = label;
    s1.getCell(`E${rowNum}`).value = val as ExcelJS.CellValue;
    if (fmt) s1.getCell(`E${rowNum}`).numFmt = fmt;
    if (idx <= 2 || idx === 6) {
      s1.getCell(`D${rowNum}`).font = { bold: true };
      s1.getCell(`E${rowNum}`).font = { bold: true };
    }
  });

  const bid = report.bidAnalysis;
  const sheet = wb.addWorksheet("Maximum Bid");
  sheet.columns = [32, 23, 26, 22, 18].map(width=>({width}));
  sheet.addRow(["Reverse underwriting", "Minimum", "Price limit", "At maximum bid", "Weakest year"]).font={bold:true};
  for (const g of bid.gates) {
    const row=sheet.addRow([g.name, `${g.threshold}${g.unit}`,g.limit===null?"Not binding":g.limit||"No bid",g.atBid===null?"N/A":`${g.atBid}${g.unit}`,g.year||"—"]);
    row.getCell(3).numFmt=currencyFmt;
    if (g.limit===m.ceilingOffer) row.font={bold:true};
  }
  sheet.addRow([]);
  for (const [label,value] of [["Maximum allowable offer",m.ceilingOffer],["Target",m.targetOffer],["Opening",m.openingOffer],["Loan at maximum",bid.loan],["Initial equity at maximum",bid.equity]] as const) {
    sheet.addRow([label,m.ceilingOffer?value:"No bid"]).getCell(2).numFmt=currencyFmt;
  }
  sheet.addRow(["Binding hurdle",bid.binding]);
  sheet.addRow([bid.reason || "Snapshot of saved assumptions. Re-run in ACQ after changes. Coverage tests use every modeled year."]);

  // ── TAB 2: Multi-Year DCF Pro Forma (with Live Formulas) ─────────────
  const s2 = wb.addWorksheet("Multi-Year DCF");
  const years = report.cashFlows;
  const months = report.monthlyFlows;
  const plan = a.operatingPlan;
  if (months && plan?.enabled) {
    const tab = (title:string,labels:string[]) => {
      const t=wb.addWorksheet(title,{views:[{state:'frozen',xSplit:1,ySplit:1}]});
      t.columns=labels.map((label,i)=>({width:Math.max(label.length+3,i===0?22:16)}));
      t.addRow(labels).eachCell(c=>{c.fill=headerFill;c.font=headerFont;});
      return t;
    };
    const rr=tab('Rent Roll',['Unit or type','Count','In-place / mo','Market / mo','First turn month','Starts / mo','Offline months','Cost / unit','Total cost']);
    for(const r of plan.rentRoll) rr.addRow([r.label,r.count,r.rent,r.market,r.start,r.pace,r.downtime,r.budget,r.count*r.budget]);
    rr.addRow(['Turn costs funded at closing in addition to other hard costs. Monthly draws do not reduce cash flow again.']);
    const ex=tab('Operating Expenses',['Expense','Annual growth','T-12','Broker','Year 2 reset',...years.map(y=>`Year ${y.year}`)]);
    for(const e of plan.expenses)ex.addRow([e.label,e.growthPct/100,e.trailing,e.broker,e.reset,...years.map(y=>annualExpense(e,y.year-1))]);
    ex.getColumn(2).numFmt=pctFmt;
    ex.addRow(['Total','','','','',...years.map(y=>y.opex)]).font={bold:true};
    const t=tab('Monthly DCF',['Month','Offline','At market','Funded draws','Gross rent','Vacancy + concessions','Ancillary','EGI','OpEx','Reserves','NOI','Interest','Principal','Debt service','End balance','Net sale','Loan payoff','Unlevered CF','Levered CF','LP (partner terms)','GP (partner terms)','Vacant units','Vacancy loss','Concessions']);
    const initial = report.waterfall.partnerCashFlows[0];
    t.addRow([0,...Array(16).fill(null),-m.totalDevelopmentCost,-m.totalEquity,initial.lp,initial.gp]);
    for(const r of months)t.addRow([r.month,r.offline,r.completed,r.renovation,r.pgi,r.vacancyAndConcessions,r.ancillaryIncome,r.egi,r.opex,r.capexReserves,r.noi,r.interest,r.principal,r.debtService,r.balance,r.exitProceedsNet,r.loanPayoff,r.totalUnleveredCf,r.totalLeveredCf,r.lp,r.gp,r.vacant,r.vacancy,r.concessions]);
    for(let c=4;c<=21;c++)t.getColumn(c).numFmt=currencyFmt;
  }
  const irrFormula=(col:string,annual:string)=>months?`(1+IRR('Monthly DCF'!${col}2:${col}${months.length+2}))^12-1`:annual;
  s2.columns = [
    { width: 30 },
    { width: 16 },
    ...years.map(() => ({ width: 16 })),
  ];

  const colLetter = (colIdx: number) => String.fromCharCode(65 + colIdx);
  const dcfHeaders = ["Line Item", "Year 0", ...years.map((y) => `Year ${y.year}`)];
  const hRow = s2.addRow(dcfHeaders);
  hRow.eachCell((cell) => {
    cell.fill = headerFill;
    cell.font = headerFont;
    cell.alignment = { horizontal: "right" };
  });
  hRow.getCell(1).alignment = { horizontal: "left" };

  // Rows 2..13
  const addDcfRow = (
    label: string,
    y0: number | null,
    vals: Array<number | ExcelJS.CellFormulaValue>,
    fmt = currencyFmt,
    bold = false,
  ) => {
    const row = s2.addRow([label, y0 ?? "", ...vals]);
    row.getCell(1).font = { bold };
    for (let c = 2; c <= years.length + 2; c++) {
      const cell = row.getCell(c);
      cell.numFmt = fmt;
      cell.font = { bold };
    }
    return row;
  };

  addDcfRow("Potential Gross Income (PGI)", null, years.map((y) => y.pgi));
  addDcfRow("Less: Vacancy & Concessions", null, years.map((y) => -y.vacancyAndConcessions));
  addDcfRow("Plus: Ancillary Income", null, years.map((y) => y.ancillaryIncome));
  addDcfRow(
    "Effective Gross Income (EGI)",
    null,
    years.map((_, i) => ({ formula: `SUM(${colLetter(i + 2)}2:${colLetter(i + 2)}4)` })),
    currencyFmt,
    true,
  );
  addDcfRow("Less: Operating Expenses", null, years.map((y) => -y.opex));
  addDcfRow("Less: CapEx Reserves", null, years.map((y) => -y.capexReserves));
  addDcfRow(
    "Net Operating Income (NOI)",
    null,
    years.map((_, i) => ({ formula: `SUM(${colLetter(i + 2)}5:${colLetter(i + 2)}7)` })),
    currencyFmt,
    true,
  );
  addDcfRow("Less: Debt Service", null, years.map((y) => -y.debtService));
  addDcfRow(
    "Operating Cash Flow Before Tax",
    null,
    years.map((_, i) => ({ formula: `${colLetter(i + 2)}8+${colLetter(i + 2)}9` })),
    currencyFmt,
    true,
  );
  addDcfRow("Net Exit Proceeds", null, years.map((y) => y.exitProceedsNet));
  addDcfRow("Less: Loan Payoff at Exit", null, years.map((y) => -y.loanPayoff));
  addDcfRow(
    "Total Levered Cash Flow",
    -m.totalEquity,
    years.map((_, i) => ({ formula: `${colLetter(i + 2)}10+${colLetter(i + 2)}11+${colLetter(i + 2)}12` })),
    currencyFmt,
    true,
  );
  addDcfRow(
    "Total Unlevered Cash Flow",
    -m.totalDevelopmentCost,
    years.map((_, i) => ({ formula: `${colLetter(i + 2)}8+${colLetter(i + 2)}11` })),
    currencyFmt,
    true,
  );

  const lastCol = colLetter(years.length + 1);
  s2.addRow([]);
  const irrRow = s2.addRow([
    months?"Annualized monthly levered IRR":"Live Excel Levered IRR (=IRR)",
    { formula: irrFormula("S", `IRR(B13:${lastCol}13)`) },
  ]);
  irrRow.getCell(1).font = { bold: true };
  irrRow.getCell(2).numFmt = pctFmt;
  irrRow.getCell(2).font = { bold: true };

  const unlevIrrRow = s2.addRow([
    months?"Annualized monthly unlevered IRR":"Live Excel Unlevered IRR (=IRR)",
    { formula: irrFormula("R", `IRR(B14:${lastCol}14)`) },
  ]);
  unlevIrrRow.getCell(1).font = { bold: true };
  unlevIrrRow.getCell(2).numFmt = pctFmt;
  unlevIrrRow.getCell(2).font = { bold: true };

  // ── TAB 3: Debt Sizing & Sources/Uses ─────────────────────────────────
  const s3 = wb.addWorksheet("Debt Sizing");
  s3.columns = [{ width: 32 }, { width: 22 }, { width: 30 }];
  const s3h = s3.addRow(["Constraint / Metric", "Amount / Value", "Notes"]);
  s3h.eachCell((c) => {
    c.fill = headerFill;
    c.font = headerFont;
  });

  const ds = report.debtSizing;
  const debtRows: Array<[string, number | ExcelJS.CellFormulaValue, string, string]> = [
    ["LTC Constrained Loan", ds.ltcConstrainedLoan, currencyFmt, `Max ${a.ltcPct}% LTC`],
    ["LTV Constrained Loan", ds.ltvConstrainedLoan, currencyFmt, `Max ${a.maxLtvPct}% LTV`],
    ["DSCR Constrained Loan", ds.dscrConstrainedLoan, currencyFmt, `Min ${a.minDscr}x DSCR`],
    ["Debt Yield Constrained Loan", ds.debtYieldConstrainedLoan, currencyFmt, `Min ${a.minDebtYieldPct}% DY`],
    ["Binding Senior Loan (=MIN)", { formula: "MIN(B2:B5)" }, currencyFmt, `Binding: ${ds.bindingConstraint}`],
    ["IO Annual Debt Service", ds.ioAnnualDebtService, currencyFmt, `${a.ioMonths} months IO @ ${a.ratePct}%`],
    ["Amortizing Annual Debt Service", ds.amortAnnualDebtService, currencyFmt, `${a.amortYears}-yr amortization`],
  ];
  for (const [k, v, fmt, note] of debtRows) {
    const r = s3.addRow([k, v, note]);
    r.getCell(2).numFmt = fmt;
    if (k.startsWith("Binding")) {
      r.getCell(1).font = { bold: true };
      r.getCell(2).font = { bold: true };
    }
  }

  // ── TAB 4: LP/GP Waterfall ────────────────────────────────────────────
  const s4 = wb.addWorksheet("LP-GP Waterfall");
  s4.columns = [
    { width: 32 },
    { width: 14 },
    { width: 14 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
  ];
  const s4h = s4.addRow([
    "Waterfall Tier",
    "LP Share %",
    "GP Share %",
    "LP Dollars",
    "GP Dollars",
    "Total Dollars",
  ]);
  s4h.eachCell((c) => {
    c.fill = headerFill;
    c.font = headerFont;
  });

  report.waterfall.tiers.forEach((t, idx) => {
    const rowIdx = 2 + idx;
    const r = s4.addRow([
      t.name,
      t.lpSharePct / 100,
      t.gpSharePct / 100,
      t.lpDollars,
      t.gpDollars,
      { formula: `D${rowIdx}+E${rowIdx}` },
    ]);
    r.getCell(2).numFmt = pctFmt;
    r.getCell(3).numFmt = pctFmt;
    r.getCell(4).numFmt = currencyFmt;
    r.getCell(5).numFmt = currencyFmt;
    r.getCell(6).numFmt = currencyFmt;
  });

  const endTier=report.waterfall.tiers.length+1;
  const totRow = s4.addRow([
    "Total Distributions",
    "",
    "",
    { formula: `SUM(D2:D${endTier})` },
    { formula: `SUM(E2:E${endTier})` },
    { formula: `SUM(F2:F${endTier})` },
  ]);
  totRow.font = { bold: true };
  totRow.getCell(4).numFmt = currencyFmt;
  totRow.getCell(5).numFmt = currencyFmt;
  totRow.getCell(6).numFmt = currencyFmt;

  // Year-by-year partner cash flows with live IRR formulas
  const flows = report.waterfall.partnerCashFlows;
  s4.addRow([]);
  const pcfHeader = s4.addRow(["Partner Cash Flows", "Year", "", "LP", "GP", "Total"]);
  pcfHeader.eachCell((c) => {
    c.fill = sectionFill;
    c.font = { bold: true };
  });
  const firstRow = pcfHeader.number + 1;
  const lastRow = pcfHeader.number + flows.length;
  for (const f of flows) {
    const n = pcfHeader.number + 1 + f.year;
    const r = s4.addRow(["", f.year, "", f.lp, f.gp, { formula: `D${n}+E${n}` }]);
    for (const c of [4, 5, 6]) r.getCell(c).numFmt = currencyFmt;
  }
  const irr = s4.addRow([
    months?"Annualized monthly IRR":"IRR (=IRR)",
    "",
    "",
    { formula: irrFormula("T", `IRR(D${firstRow}:D${lastRow})`) },
    { formula: irrFormula("U", `IRR(E${firstRow}:E${lastRow})`) },
  ]);
  irr.font = { bold: true };
  irr.getCell(4).numFmt = pctFmt;
  irr.getCell(5).numFmt = pctFmt;

  const cap=report.waterfall.partnership;
  if(cap && a.partnership){
    const t=wb.addWorksheet('Partnership',{views:[{state:'frozen',xSplit:1,ySplit:1}]});
    const headers=[months?'Month':'Year','Equity cash','Net refi¹','Debt service¹','Exit payoff¹','Sponsor fees','Preferred CF','Unpaid coupon','Pref balance','LP','GP','Catch-up in GP','Check'];
    t.columns=headers.map((_,i)=>({width:i===0?30:19}));
    t.addRow(headers).eachCell(c=>{c.fill=headerFill;c.font=headerFont});
    for(const r of cap.rows){const n=r.period+2;t.addRow([r.period,r.available,r.refi,r.service,r.payoff,r.fees,r.preferred,r.accrued,r.outstanding,r.lp,r.gp,r.catchup,{formula:`ROUND(B${n}-F${n}-G${n}-J${n}-K${n},2)`}]);}
    for(let i=2;i<=13;i++)t.getColumn(i).numFmt=currencyFmt;
    t.addRow(['¹ Already included in equity cash. The property DCF and bid exclude refinancing.']);
    for(const [label,val] of [['Preferred shortfall',cap.shortfall],['Sponsor net profit',cap.sponsorProfit],['Refinance loan',cap.refiLoan],['Original loan retired',cap.refiPayoff],['Refinance fees',cap.refiFees],['Promote',report.waterfall.gpPromoteDollars]])t.addRow([label,val]);
    for(const [key,val] of Object.entries(a.partnership))t.addRow([key,val]).getCell(2).numFmt='0.00';
  }
  // ── TAB 5: Sensitivity & Audit ────────────────────────────────────────
  const s5 = wb.addWorksheet("Sensitivity & Audit");
  s5.columns = [
    { width: 28 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
  ];
  const sm = report.sensitivityExitVsRent;
  const s5h = s5.addRow([
    "Exit Cap \\ Rent Growth",
    ...sm.colValues.map((v) => `${v.toFixed(2)}%`),
  ]);
  s5h.eachCell((c) => {
    c.fill = headerFill;
    c.font = headerFont;
  });

  sm.cells.forEach((rowCells, ri) => {
    const r = s5.addRow([
      `${sm.rowValues[ri].toFixed(2)}% Exit Cap`,
      ...rowCells.map((c) => c.leveredIrrPct / 100),
    ]);
    for (let c = 2; c <= rowCells.length + 1; c++) {
      r.getCell(c).numFmt = pctFmt;
    }
  });

  s5.addRow([]);
  const audHeader = s5.addRow([
    "Computation Audit Metric",
    "Reported",
    "Recomputed",
    "Variance (bps)",
    "Status",
  ]);
  audHeader.eachCell((c) => {
    c.fill = sectionFill;
    c.font = { bold: true };
  });
  for (const item of report.computationAudit) {
    s5.addRow([
      item.metric,
      item.reportedValue,
      item.recomputedValue,
      item.varianceBps,
      item.passed ? "PASS" : "FLAGGED",
    ]);
  }

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
