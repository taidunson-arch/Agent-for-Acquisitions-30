import test from "node:test";
import assert from "node:assert/strict";
import type { BuyBoxRow, DealAssumptionsRecord, DealRow } from "@workspace/db";
import {
  buildUnderwritingReport,
  projectDcf,
  generateIcMemoAndLoi,
} from "./underwritingEngine";

const base: DealAssumptionsRecord = {
  units: 168,
  ltcPct: 68,
  minDscr: 1.25,
  ratePct: 6.15,
  ioMonths: 24,
  hardCosts: 3150000,
  holdYears: 5,
  maxLtvPct: 70,
  totalSqft: 151200,
  amortYears: 30,
  exitCapPct: 5.35,
  marketRent: 1745,
  vacancyPct: 5.5,
  askingPrice: 28500000,
  currentRent: 1465,
  ancillaryPct: 5.5,
  opexRatioPct: 38.5,
  softCostsPct: 8,
  hurdle1IrrPct: 13,
  hurdle2IrrPct: 18,
  opexGrowthPct: 2.75,
  prefReturnPct: 8,
  rentGrowthPct: 3.25,
  closingCostPct: 2,
  concessionsPct: 1,
  contingencyPct: 10,
  landOrArvValue: 36800000,
  minDebtYieldPct: 7.5,
  lpEquitySplitPct: 90,
  hurdle1LpSplitPct: 80,
  hurdle2LpSplitPct: 70,
  dispositionCostPct: 1.5,
  capexReservePerUnit: 300,
};
const buyBox = {
  name: "Test",
  minLeveredIrrPct: 15.5,
  minEquityMultiple: 1.85,
  minDevSpreadBps: 125,
  minDscr: 1.25,
  maxLtcPct: 70,
  strongAdvantageScore: 72,
  negotiateScore: 52,
} as BuyBoxRow;
const deal = {
  id: "test-deal",
  dealName: "Test",
  strategy: "value_add",
  assetType: "multifamily",
  assumptions: base,
} as DealRow;
function report(changes: Partial<DealAssumptionsRecord> = {}) {
  return buildUnderwritingReport({
    deal,
    buyBox,
    assumptionsOverride: { ...base, ...changes },
    allDeals: [],
    documents: [],
    compsCount: 0,
  });
}

test("ask changes negotiation room, never valuation", () => {
  const low = report({ askingPrice: 5e6 }),
    high = report({ askingPrice: 1e8 });
  assert.deepEqual(low.bidAnalysis, high.bidAnalysis);
  assert.equal(high.metrics.ceilingOffer, 27284102);
  assert.equal(low.metrics.ceilingOffer, high.metrics.ceilingOffer);
  assert.ok(low.metrics.targetOffer <= 5e6);
  assert.notEqual(high.verdict, "STRONG ADVANTAGE");
});

for (const [binding, changes] of [
  ["Yield spread", {}],
  ["Levered IRR", { bidIrrPct: 25 }],
  ["Equity multiple", { bidMultiple: 3 }],
  ["Minimum DSCR", { bidDscr: 1.6 }],
  ["Minimum debt yield", { bidDebtYieldPct: 10 }],
] as const) {
  test(`${binding}: the next dollar fails`, () => {
    const { metrics, bidAnalysis } = report(changes);
    assert.equal(bidAnalysis.binding, binding);
    const [rate, multiple, coverage, yieldPct, spread] = bidAnalysis.gates.map(
      (g) => g.threshold,
    );
    function clears(price: number) {
      const p = projectDcf({ ...base, askingPrice: price }, deal.strategy);
      const future = p.leveredSeries.slice(1);
      // Fixture has positive operating cash flows; compound all flows to sale.
      const fv = p.leveredSeries.reduce(
        (balance, flow) => balance * (1 + rate / 100) + flow,
        0,
      );
      return (
        fv >= 0 &&
        future.reduce((s, f) => s + f, 0) >= multiple * p.totalEquity &&
        p.annual.every(
          (y) =>
            y.noi >= coverage * y.debtService &&
            y.noi * 100 >= yieldPct * p.seniorLoan,
        ) &&
        p.stabilizedNoi * 10000 >=
          p.totalDevelopmentCost * (100 * p.exitCapPct + spread)
      );
    }
    assert.ok(clears(metrics.ceilingOffer));
    assert.ok(!clears(metrics.ceilingOffer + 1));
  });
}
test("no feasible price suppresses the LOI", () => {
  const r = report({ hardCosts: 200e6 });
  assert.equal(r.metrics.ceilingOffer, 0);
  assert.equal(r.verdict, "PASS");
  assert.match(generateIcMemoAndLoi(deal, r).loiDraftMarkdown, /No LOI/);
});
test("all cash does not invent debt or impose credit limits", () => {
  const r = report({ ltcPct: 0 });
  assert.equal(r.bidAnalysis.loan, 0);
  assert.ok(r.metrics.ceilingOffer > 0);
  for (const gate of r.bidAnalysis.gates.slice(2, 4)) {
    assert.equal(gate.atBid, null);
    assert.equal(gate.limit, null);
  }
});
test("buy box minimums and max leverage cannot be overridden by looser inputs", () => {
  const r = report({ bidIrrPct: 1, bidMultiple: 1, bidDscr: 1, ltcPct: 90 });
  assert.equal(r.bidAnalysis.maxLtcPct, 70);
  assert.deepEqual(
    r.bidAnalysis.gates.slice(0, 3).map((g) => g.threshold),
    [15.5, 1.85, 1.25],
  );
});

test("monthly turns, annual totals, forward exit and bid reconcile", () => {
  const operatingPlan = {
    enabled: true,
    rentRoll: [
      {
        label: "A",
        count: 168,
        rent: 1465,
        market: 1745,
        start: 2,
        pace: 14,
        downtime: 1,
        budget: 5000,
      },
    ],
    expenses: [
      {
        label: "Property taxes",
        annualCost: 900000,
        reset: 1000000,
        growthPct: 3,
        broker: 1,
        trailing: 2,
      },
    ],
  };
  const data = { operatingPlan, ioMonths: 17, bidIrrPct: 27 };
  const r = report(data),
    months = r.monthlyFlows!;
  const near = (a: number, b: number, tolerance = 1e-5) =>
    assert.ok(Math.abs(a - b) < tolerance, `${a} vs ${b}`);
  assert.deepEqual(r.computationAudit.filter(x=>!x.passed),[]);
  assert.equal(months.length, 60);
  assert.equal(months[1].offline, 14);
  assert.equal(months[1].pgi, 154 * 1465);
  assert.equal(months[2].completed, 14);
  assert.equal(months[16].principal, 0);
  assert.ok(months[17].principal > 0);
  assert.equal(months[59].balance, 0);
  assert.equal(
    months.reduce((s, m) => s + m.renovation, 0),
    840000,
  );
  assert.equal(r.metrics.hardCosts, base.hardCosts + 840000);
  near(r.cashFlows[1].opex, 1000000);
  near(r.cashFlows[2].opex, 1030000);
  for (const m of months) near(m.lp + m.gp, m.totalLeveredCf);
  for (const y of r.cashFlows)
    for (const k of [
      "noi",
      "debtService",
      "totalLeveredCf",
      "totalUnleveredCf",
    ] as const)
      near(
        y[k],
        months
          .slice(12 * (y.year - 1), 12 * y.year)
          .reduce((s, m) => s + m[k], 0),
      );
  const forward =
    168 * 1745 * 12 * 1.0325 ** 5 * 0.935 * 1.055 -
    1000000 * 1.03 ** 4 -
    168 * 300 * 1.0275 ** 5;
  near(r.metrics.exitValuation, forward / 0.0535, 0.51);
  assert.equal(r.bidAnalysis.binding, "Levered IRR");
  const pv = (price: number) =>
    projectDcf(
      { ...base, ...data, askingPrice: price },
      deal.strategy,
    ).leveredSeries.reduce((s, v, t) => s + v / 1.27 ** (t / 12), 0);
  assert.ok(
    pv(r.metrics.ceilingOffer) >= 0 && pv(r.metrics.ceilingOffer + 1) < 0,
  );
  operatingPlan.expenses[0].broker = 2000000;
  assert.deepEqual(
    r.bidAnalysis,
    report({ ...data, askingPrice: 1e8 }).bidAnalysis,
  );
  assert.deepEqual(
    report({ operatingPlan: { ...operatingPlan, enabled: false } }).metrics,
    report().metrics,
  );
});

const terms = {
  preferredPct: 20,
  couponPct: 10,
  managementPct: 1,
  catchupPct: 20,
  residualLpPct: 60,
  refiYear: 3,
  refiRatePct: 6,
  refiCapPct: 5.5,
  refiLtvPct: 65,
  refiFeePct: 1,
};
const nearCash = (a: number, b: number) =>
  assert.ok(Math.abs(a - b) < 0.0001, `${a} vs ${b}`);
for (const monthly of [false, true])
  test(`partnership reconciles ${monthly ? "monthly" : "annual"} refinance without repricing acquisition`, () => {
    const operatingPlan = monthly
      ? {
          enabled: true,
          rentRoll: [
            {
              label: "All",
              count: 168,
              rent: 1465,
              market: 1745,
              start: 2,
              pace: 14,
              downtime: 1,
              budget: 5000,
            },
          ],
          expenses: [{ label: "All", annualCost: 1100000, growthPct: 3 }],
        }
      : undefined;
    const r = report({ partnership: terms, operatingPlan });
    const std = report({ operatingPlan });
    assert.deepEqual(r.bidAnalysis, std.bidAnalysis);
    assert.deepEqual(r.metrics, std.metrics);
    const w = r.waterfall,
      c = w.partnership!,
      frequency = monthly ? 12 : 1;
    assert.equal(c.rows.length, 5 * frequency + 1);
    nearCash(c.refiNet, c.refiLoan * 0.99 - c.refiPayoff);
    nearCash(c.rows[3 * frequency].refi, c.refiNet);
    nearCash(
      c.rows[3 * frequency + 1].service,
      (c.refiLoan * 0.06) / frequency,
    );
    nearCash(c.rows.at(-1)!.payoff, c.refiLoan);
    nearCash(c.preferredCapital, r.metrics.totalEquity * 0.2);
    nearCash(c.sponsorProfit, w.gpDistributions - w.gpEquity + c.fees);
    for (const row of c.rows) {
      nearCash(row.available, row.lp + row.gp + row.fees + row.preferred);
      if (monthly && row.period) {
        nearCash(row.lp, r.monthlyFlows![row.period - 1].lp);
        nearCash(row.gp, r.monthlyFlows![row.period - 1].gp);
      }
    }
    nearCash(
      w.tiers.reduce((s, t) => s + t.totalDollars, 0),
      w.totalDistributions,
    );
    nearCash(
      w.partnerCashFlows.reduce((s, t) => s + t.lp, 0),
      w.lpDistributions - w.lpEquity,
    );
    nearCash(
      w.partnerCashFlows.reduce((s, t) => s + t.gp, 0),
      w.gpDistributions - w.gpEquity,
    );
  });

import { scenarioProjection } from './strategy';
test('combined stress extends unit downtime without overwriting leases or charging the renovation twice',()=>{
 const a={...base,operatingPlan:{enabled:true,rentRoll:[{label:'Units',count:168,rent:1465,market:1745,start:2,pace:14,downtime:1,budget:5000}],expenses:[]}};
 const original=structuredClone(a);
 const normal=scenarioProjection(a,'value_add',15);
 const delayed=scenarioProjection(a,'value_add',15,{rate:100,exit:50,delay:2,rent:5,discount:0});
 assert.deepEqual(a,original);assert.equal(delayed.basis,normal.basis);assert.ok(delayed.npv<normal.npv);
 const extended={...a,operatingPlan:{...a.operatingPlan,rentRoll:a.operatingPlan.rentRoll.map(r=>({...r,downtime:3}))}};
 assert.deepEqual(scenarioProjection(a,'value_add',15,{rate:0,exit:0,delay:2,rent:0,discount:0}),scenarioProjection(extended,'value_add',15));
});

import {compare,validTerms} from './terms';
const proposal={price:base.askingPrice,credit:0,carry:0,assumed:0,preferred:0,carryRate:5,carryYears:5,assumedRate:4,assumedYears:5,amortYears:25,prefRate:9};
test('seller note reduces common funding and charges coupon plus principal once',()=>{
 const [loan,note]=compare(deal,buyBox,{...proposal,carry:1000000});
 assert.equal(loan.irr,report().metrics.leveredIrrPct);
 assert.equal(loan.equity-note.equity,1000000);
 assert.equal(loan.firstCash-note.firstCash,50000);
 assert.equal(note.balloon-loan.balloon,1000000);
});
test('loan assumption replaces senior debt and early maturity requires capital',()=>{
 const [,assumption]=compare(deal,buyBox,{...proposal,assumed:17000000,assumedYears:2,assumedRate:0});
 assert.equal(assumption.senior,17000000);assert.ok(assumption.calls>10000000);assert.ok(Math.abs(assumption.balloon-17000000*23/25)<.01);
 assert.equal(validTerms({...proposal,assumed:100000,assumedYears:26}),false);
});
test('credit, preferred contribution and coupon do not reprice underwriting',()=>{
 const [loan,pref]=compare(deal,buyBox,{...proposal,credit:100000,preferred:1000000});assert.equal(pref.basis,report().metrics.totalDevelopmentCost-100000);assert.equal(pref.equity,loan.equity-1000000);assert.equal(loan.firstCash-pref.firstCash,90000);assert.equal(pref.prefShortfall,0);assert.throws(()=>compare(deal,buyBox,{...proposal,preferred:30000000}));
});

import {simulate} from './risk/simulation';
test('zero volatility reproduces monthly deal cash flows and bid ceiling without refinancing',async()=>{
 const assumptions={...base,operatingPlan:{enabled:true,rentRoll:[{label:'All',count:168,rent:1465,market:1745,start:2,pace:14,downtime:1,budget:5000}],expenses:[{label:'Expenses',annualCost:1000000,growthPct:3}]}};
 const reference=report(assumptions);
 const result=await simulate([{deal:{...deal,market:'Raleigh, NC',assumptions},box:buyBox}],{ids:[deal.id],rate:0,exit:0,expenses:0,rent:0,vacancy:0,target:15,confidence:80,seed:42});
 const row=result.deals[0];assert.equal(result.trials,10000);assert.equal(row.ceiling,reference.metrics.ceilingOffer);assert.equal(row.offer,row.ceiling);assert.ok(Math.abs(row.outcomes.irr[2]-reference.metrics.leveredIrrPct)<.01);assert.equal(row.outcomes.profit[0],row.outcomes.profit[4]);
});

test('nonpositive acquisition NOI binds enabled income constraints, not stabilized development',()=>{
  for (const capexReservePerUnit of [0, 15000]) {
    const a={...base,currentRent:0,capexReservePerUnit};
    for (const limits of [{minDscr:0},{minDebtYieldPct:0},{}]) {
      const p=projectDcf({...a,...limits},'value_add');
      assert.equal(p.seniorLoan,0);
      assert.ok(p.dscrConstrainedLoan>=0 && p.debtYieldConstrainedLoan>=0);
    }
  }
  assert.ok(projectDcf({...base,currentRent:0},'ground_up_dev').seniorLoan>0);
  assert.ok(projectDcf({...base,currentRent:0,minDscr:0,minDebtYieldPct:0},'value_add').seniorLoan>0);
});
test('seller letter excludes counter and valuation information',()=>{
  const r=report({askingPrice:5e6});
  const letter=generateIcMemoAndLoi(deal,r).loiDraftMarkdown;
  assert.ok(letter.includes(r.metrics.openingOffer.toLocaleString()));
  assert.doesNotMatch(letter,/target|ceiling|counter|underwritten/i);
});
test('duplicate OMs do not earn coverage, reconciliation or confidence; share alerts use actual basis',()=>{
  const d={...deal,market:'A'};
  const make=(n:number)=>buildUnderwritingReport({deal:d,buyBox:{...buyBox,maxMarketConcentrationCount:5,maxAssetTypeConcentrationCount:8},documents:Array(n).fill({docType:'om'}),allDeals:[d],compsCount:0});
  const r=make(5);
  assert.equal(r.modelConfidencePct,make(1).modelConfidencePct);
  assert.equal(r.verificationItems[0].source,'1/3 uploaded');
  assert.equal(r.verificationItems[1].status,'not_performed');
  assert.ok(r.portfolioChecks.every(c=>!c.withinLimit && c.note.includes('100%')));
});

test('cash flow reconciliation fails altered published outputs',async()=>{
  const {financialChecks}=await import('./financialChecks');
  const {runCoreDcf}=await import('./underwritingEngine');
  const c=runCoreDcf(base,'value_add');
  const checks=()=>financialChecks(base,c,Math.round(base.askingPrice/base.units));
  assert.deepEqual(checks().filter(x=>!x.passed),[]);
  for (const key of ['year1Noi','year1Dscr','exitValuation','stabilizedYocPct','totalEquity','goingInCapPct','year1DebtYieldPct','year1CocPct'] as const){
    const saved=c[key];c[key]+=500;
    assert.ok(checks().some(x=>!x.passed),key);c[key]=saved;
  }
  c.cashFlows[1].totalLeveredCf+=500;
  assert.ok(checks().some(x=>!x.passed));
});

test('fallback parser preserves dollar suffixes, grouping, negative NOI and zero vacancy',async()=>{
  const {fallbackDeterministicParse: parse}=await import('./documentParser');
  for (const text of ['$24.5M','$24.5 million','$24,500,000'])
    assert.equal(parse('om','Asking Price: '+text).extractedAskingPrice,24500000);
  assert.equal(parse('t12','T-12 NOI: $1.42M').extractedTrailingNoi,1420000);
  assert.equal(parse('t12','NOI: 850k').extractedTrailingNoi,850000);
  assert.equal(parse('t12','NOI: -$12,000').extractedTrailingNoi,-12000);
  assert.equal(parse('rent_roll','Vacancy 0%').extractedVacancyPct,0);
});

test('input contract rejects nonfinite data, out-of-range extractions, oversized text but reads historical inputs',async()=>{
  const {CreateDealBody,GetDealResponse,ExtractBrokerFileResponse,ParseDealDocumentBody}=await import('@workspace/api-zod');
  const invalid={...base,vacancyPct:250};
  assert.ok(GetDealResponse.shape.assumptions.safeParse(invalid).success);
  for(const input of [invalid,{...base,ltcPct:Infinity},{...base,ratePct:NaN},{...base,dispositionCostPct:100}])
    assert.equal(CreateDealBody.shape.assumptions.safeParse(input).success,false);
  const doc={fileName:'test.txt',docType:'om',summary:'test',redFlags:[],costs:[],leases:[],parsedByAi:false};
  assert.ok(ExtractBrokerFileResponse.safeParse({...doc,extractedVacancyPct:0}).success);
  for (const fields of [{extractedInPlaceRent:-1},{extractedUnits:1.5},{extractedVacancyPct:101}])
    assert.equal(ExtractBrokerFileResponse.safeParse({...doc,...fields}).success,false);
  assert.equal(ParseDealDocumentBody.safeParse({...doc,applyToAssumptions:true,rawContent:'x'.repeat(1500001)}).success,false);
});

test('punctuation cannot become zero or erase unit counts in ordinary prose', async () => {
  const { fallbackDeterministicParse: parse } = await import('./documentParser');
  const listing = parse('om', '168 units, Asking Price $28,500,000');
  assert.equal(listing.extractedUnits, 168);
  assert.equal(listing.extractedAskingPrice, 28500000);
  const prose = parse('om', 'current rent, market rent, trailing NOI, and price, to follow');
  for (const [key, value] of Object.entries(prose)) {
    if (key.startsWith('extracted')) assert.equal(value, null, key);
  }
  for (const dash of ['-', '–', '—']) {
    assert.equal(parse('om', `Asking Price ${dash} $24,500,000`).extractedAskingPrice, 24500000);
  }
  assert.equal(parse('om', 'Vacancy-5%').extractedVacancyPct, 5);
  assert.equal(parse('om', 'Vacancy 0%').extractedVacancyPct, 0);
  assert.equal(parse('om', 'Current rent: $0').extractedInPlaceRent, 0);
  assert.equal(parse('t12', 'Trailing NOI -$12,000').extractedTrailingNoi, -12000);
});
