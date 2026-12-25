import {inFirm,owned,principal} from '../lib/access';
import {committee,confirmed,closeApproved,approvalRecords,signedGrids} from "./committee";
import {learningTable} from "@workspace/db";
import { computedCache } from "../lib/portfolioCache";
import { setImmediate as yieldLoop } from "node:timers/promises";
import {and,getTableColumns} from "drizzle-orm";
import learning from "./learning";
import risk from "./risk";
import {resolveBuyBox} from "./buyBox";
import execution from "./execution";
import {candidate} from "../lib/strategy";
import {StressPortfolioBody, StressPortfolioResponse} from "@workspace/api-zod";
import {extractBrokerFile} from "../lib/brokerIntake";
import {ExtractBrokerFileResponse,ExtractBrokerFileBody,CommitBrokerPackageBody} from "@workspace/api-zod";
import { planError } from "../lib/monthly";
import { review } from "../lib/analyst";
import { Router, type IRouter } from "express";
import crypto from "node:crypto";
import { eq, desc, sql } from "drizzle-orm";
import {
  db,
  buyBoxesTable,
  dealsTable,
  dealDocumentsTable,
  dealCompsTable,
  ddChecklistItemsTable,
  type BuyBoxRow, type DealCompRow, type DealDocumentRow, type DdChecklistItemRow,
  type DealRow,
} from "@workspace/db";
import {
  ReviewDealParams, ReviewDealBody,
  CreateDealBody,
  UpdateDealBody,
  RunUnderwritingBody,
  CompareDealsBody,
  ParseDealDocumentBody,
  CreateChecklistItemBody,
  UpdateChecklistItemBody,
  AddDealCompBody,
  CreateBuyBoxBody,
  UpdateBuyBoxBody,
} from "@workspace/api-zod";
import {
  headline, buildUnderwritingReport,
  generateIcMemoAndLoi,
} from "../lib/underwritingEngine";
import { parseRealEstateDocument } from "../lib/documentParser";
import { buildExcelUnderwritingModel } from "../lib/excelExport";


function inputError(error: {issues: {path: PropertyKey[]; message: string}[]}) {
  const issue = error.issues[0];
  return `${issue.path.map(String).join(".") || "Input"}: ${issue.message}`;
}

const router: IRouter = Router();

// Existing records belong to primary. Provisioned firms always start empty.
router.use(execution);
router.use(risk);
router.use(learning);
router.use(committee(assembleDealDetail));

function serializeBuyBox(b: BuyBoxRow) {
  return {
    id: b.id,
    name: b.name,
    versionTag: b.versionTag,
    strategy: b.strategy,
    minLeveredIrrPct: b.minLeveredIrrPct,
    minEquityMultiple: b.minEquityMultiple,
    minDevSpreadBps: b.minDevSpreadBps,
    minDscr: b.minDscr,
    maxLtcPct: b.maxLtcPct,
    maxMarketConcentrationCount: b.maxMarketConcentrationCount,
    maxAssetTypeConcentrationCount: b.maxAssetTypeConcentrationCount,
    strongAdvantageScore: b.strongAdvantageScore,
    negotiateScore: b.negotiateScore,
    isDefault: b.isDefault,
    updatedAt: b.updatedAt.toISOString(),
  };
}

const {rawContent: _raw, ...documentColumns}=getTableColumns(dealDocumentsTable);
const reports=computedCache<ReturnType<typeof buildUnderwritingReport>>(48);
const stressRows=computedCache<ReturnType<typeof candidate>>(512);
const summariesCache=computedCache<ReturnType<typeof summarize>>(1024);
export function clearPortfolioCaches(){reports.clear();stressRows.clear();summariesCache.clear()}
const snapshot={isolationLevel:'repeatable read',accessMode:'read only'} as const;

async function assembleDealDetail(dealId:string, store?:Pick<typeof db,'select'>,raw=false):Promise<ReturnType<typeof serializeDetail>|null>{
  if(!store)return db.transaction(tx=>assembleDealDetail(dealId,tx,raw),snapshot);
  const allDeals=await store.select().from(dealsTable).where(inFirm(dealsTable));
  const deal=allDeals.find(d=>d.id===dealId);
  if(!deal)return null;
  const buyBox=await resolveBuyBox(deal.buyBoxId,deal.strategy,await store.select().from(buyBoxesTable).where(inFirm(buyBoxesTable)));
  const documents=await store.select(documentColumns).from(dealDocumentsTable).where(inFirm(dealDocumentsTable,eq(dealDocumentsTable.dealId,dealId))).orderBy(desc(dealDocumentsTable.uploadedAt),dealDocumentsTable.id);
  const comps=await store.select().from(dealCompsTable).where(inFirm(dealCompsTable,eq(dealCompsTable.dealId,dealId))).orderBy(dealCompsTable.id);
  const checklist=await store.select().from(ddChecklistItemsTable).where(inFirm(ddChecklistItemsTable,eq(ddChecklistItemsTable.dealId,dealId))).orderBy(ddChecklistItemsTable.id);
  const inputs={deal,buyBox,documents,allDeals,compsCount:comps.length};
  const report=raw ? buildUnderwritingReport(inputs) : {...reports.get(inputs,()=>buildUnderwritingReport(inputs)),generatedAt:new Date().toISOString()};
  const detail=serializeDetail(deal,documents,comps,checklist,report);
  if(!raw && deal.stage==='ic_approved'){
    const records=await approvalRecords(store,[dealId]);
    if(!confirmed(detail,buyBox,records.get(dealId)??[])) detail.stage='due_diligence';
  }
  return detail;
}
function serializeDetail(deal:DealRow, documents:Omit<DealDocumentRow,'rawContent'>[],comps:DealCompRow[],checklist:DdChecklistItemRow[],report:ReturnType<typeof buildUnderwritingReport>){
  return {
    id: deal.id,
    dealName: deal.dealName,
    address: deal.address,
    market: deal.market,
    submarket: deal.submarket,
    assetType: deal.assetType,
    strategy: deal.strategy,
    stage: deal.stage,
    sponsorName: deal.sponsorName,
    brokerName: deal.brokerName,
    buyBoxId: deal.buyBoxId,
    notes: deal.notes,
    assumptions: deal.assumptions,
    report,
    documents: documents.map((d) => ({
      id: d.id,
      dealId: d.dealId,
      docType: d.docType,
      fileName: d.fileName,
      uploadedAt: d.uploadedAt.toISOString(),
      parsedByAi: d.parsedByAi,
      extractedUnits: d.extractedUnits,
      extractedAskingPrice: d.extractedAskingPrice,
      extractedInPlaceRent: d.extractedInPlaceRent,
      extractedMarketRent: d.extractedMarketRent,
      extractedTrailingNoi: d.extractedTrailingNoi,
      extractedOpexRatioPct: d.extractedOpexRatioPct,
      extractedVacancyPct: d.extractedVacancyPct,
      redFlags: d.redFlags ?? [],
      summary: d.summary,
    })),
    comps: comps.map((c) => ({
      id: c.id,
      dealId: c.dealId,
      address: c.address,
      distanceMi: c.distanceMi,
      units: c.units,
      yearBuilt: c.yearBuilt,
      pricePerUnit: c.pricePerUnit,
      capRatePct: c.capRatePct,
      avgRent: c.avgRent,
      saleDate: c.saleDate,
      source: c.source,
    })),
    checklist: checklist.map((item) => ({
      id: item.id,
      dealId: item.dealId,
      category: item.category,
      title: item.title,
      status: item.status,
      owner: item.owner,
      dueDate: item.dueDate,
      notes: item.notes,
    })),
    createdAt: deal.createdAt.toISOString(),
    updatedAt: deal.updatedAt.toISOString(),
  };
}

type Related={docs:Omit<DealDocumentRow,'rawContent'>[];comps:DealCompRow[];checks:DdChecklistItemRow[]};
function summarize(deal:DealRow,buyBox:BuyBoxRow,{docs,comps,checks}:Related,deals:DealRow[],records:{kind:string;record:unknown}[]){
  const inputs={deal,buyBox,documents:docs,allDeals:deals,compsCount:comps.length};
  const grids=deal.stage==='ic_approved'?signedGrids(records):undefined;
  const full=grids?buildUnderwritingReport(inputs,grids):null;
  const stage=deal.stage==='ic_approved' && (!full || !confirmed(serializeDetail(deal,docs,comps,checks,full),buyBox,records))?'due_diligence':deal.stage;
  const report=full??headline(inputs);
      const openFlagsCount =
        checks.filter((c) => c.status === "flagged").length +
        report.reconciliation.filter(
          (r) => r.severity === "critical" || r.severity === "warning",
        ).length;

      return {
        id: deal.id,
        dealName: deal.dealName,
        address: deal.address,
        market: deal.market,
        submarket: deal.submarket,
        assetType: deal.assetType,
        strategy: deal.strategy,
        stage: stage,
        sponsorName: deal.sponsorName,
        units: deal.assumptions.units,
        askingPrice: deal.assumptions.askingPrice,
        totalDevelopmentCost: report.metrics.totalDevelopmentCost,
        verdict: report.verdict,
        score: report.scores.total,
        leveredIrrPct: report.metrics.leveredIrrPct,
        equityMultiple: report.metrics.equityMultiple,
        stabilizedYocPct: report.metrics.stabilizedYocPct,
        devSpreadBps: report.metrics.devSpreadBps,
        year1Dscr: report.metrics.year1Dscr,
        modelConfidencePct: report.modelConfidencePct,
        documentsCount: docs.length,
        openFlagsCount,
        updatedAt: deal.updatedAt.toISOString(),
      };
}
async function buildDealSummaries(){
  const {deals,boxes,docs,comps,checks,approvals}=await db.transaction(async tx=>{
    const deals=await tx.select().from(dealsTable).where(inFirm(dealsTable)).orderBy(desc(dealsTable.updatedAt),dealsTable.id);
    const boxes=await tx.select().from(buyBoxesTable).where(inFirm(buyBoxesTable));
    const docs=await tx.select(documentColumns).from(dealDocumentsTable).where(inFirm(dealDocumentsTable)).orderBy(desc(dealDocumentsTable.uploadedAt),dealDocumentsTable.id);
    const comps=await tx.select().from(dealCompsTable).where(inFirm(dealCompsTable)).orderBy(dealCompsTable.id);
    const checks=await tx.select().from(ddChecklistItemsTable).where(inFirm(ddChecklistItemsTable)).orderBy(ddChecklistItemsTable.id);
    const approvals=await approvalRecords(tx,deals.filter(d=>d.stage==='ic_approved').map(d=>d.id));
    return {deals,boxes,docs,comps,checks,approvals};
  },snapshot);
  const byDeal=new Map<string,Related>();
  for(const d of deals)byDeal.set(d.id,{docs:[],comps:[],checks:[]});
  for(const d of docs)byDeal.get(d.dealId)?.docs.push(d);
  for(const c of comps)byDeal.get(c.dealId)?.comps.push(c);
  for(const c of checks)byDeal.get(c.dealId)?.checks.push(c);
  const portfolio=approvals.size?crypto.createHash('sha256').update(JSON.stringify(deals)).digest('hex'):null;
  const result=[];
  for(const d of deals){
    const box=await resolveBuyBox(d.buyBoxId,d.strategy,boxes);
    const related=byDeal.get(d.id)!;
    const history=approvals.get(d.id)??[];
    result.push(summariesCache.get([d,box,related,history,d.stage==='ic_approved'?portfolio:null],()=>summarize(d,box,related,deals,history)));
    await yieldLoop();
  }
  return result;
}


// ── Portfolio Summary ──────────────────────────────────────────────────
router.post("/portfolio/stress", async (req, res): Promise<void> => {
  const input = StressPortfolioBody.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ error: "Check scenario limits." });
    return;
  }
  const [deals, boxes, flags] = await Promise.all([
    db.select().from(dealsTable).where(inFirm(dealsTable)), db.select().from(buyBoxesTable).where(inFirm(buyBoxesTable)),
    db.select({dealId: ddChecklistItemsTable.dealId}).from(ddChecklistItemsTable).where(inFirm(ddChecklistItemsTable, eq(ddChecklistItemsTable.status, "flagged"))),
  ]);
  const rows=[];
  const counts=new Map<string,number>();
  for(const flag of flags)counts.set(flag.dealId,(counts.get(flag.dealId)??0)+1);
  for(const d of deals){
    if(d.stage==='passed') continue;
    const box=await resolveBuyBox(d.buyBoxId,d.strategy,boxes);
    const count=counts.get(d.id)??0;
    rows.push(stressRows.get([d,box,input.data,count],()=>candidate(d,box,input.data,count)));
    await yieldLoop();
  }
  res.json(StressPortfolioResponse.parse(rows));
});

router.get("/portfolio/summary", async (_req, res, next) => {
  try {
    const summaries = await buildDealSummaries();
    const active = summaries.filter((d) => d.stage !== "passed");

    const totalPipelineBasis = active.reduce(
      (s, d) => s + d.totalDevelopmentCost,
      0,
    );
    const totalUnits = active.reduce((s, d) => s + d.units, 0);
    const avgScore =
      active.length > 0
        ? Math.round(
            (active.reduce((s, d) => s + d.score, 0) / active.length) * 10,
          ) / 10
        : 0;
    const avgLeveredIrrPct =
      active.length > 0
        ? Math.round(
            (active.reduce((s, d) => s + d.leveredIrrPct, 0) / active.length) *
              10,
          ) / 10
        : 0;
    const avgDevSpreadBps =
      active.length > 0
        ? Math.round(
            active.reduce((s, d) => s + d.devSpreadBps, 0) / active.length,
          )
        : 0;
    const strongAdvantageCount = active.filter(
      (d) => d.verdict === "STRONG ADVANTAGE",
    ).length;

    const stages = [
      "intake",
      "screening",
      "underwriting",
      "loi",
      "due_diligence",
      "ic_approved",
      "closed",
      "passed",
    ] as const;

    const stageBreakdown = stages.map((stage) => {
      const matching = summaries.filter((d) => d.stage === stage);
      return {
        stage,
        count: matching.length,
        totalBasis: matching.reduce((s, d) => s + d.totalDevelopmentCost, 0),
      };
    });

    const marketMap = new Map<string, { count: number; totalBasis: number }>();
    for (const d of active) {
      const cur = marketMap.get(d.market) ?? { count: 0, totalBasis: 0 };
      cur.count += 1;
      cur.totalBasis += d.totalDevelopmentCost;
      marketMap.set(d.market, cur);
    }
    const marketExposure = Array.from(marketMap.entries())
      .map(([market, v]) => ({
        market,
        count: v.count,
        totalBasis: v.totalBasis,
        sharePct:
          totalPipelineBasis > 0
            ? Math.round((v.totalBasis / totalPipelineBasis) * 1000) / 10
            : 0,
      }))
      .sort((a, b) => b.totalBasis - a.totalBasis);

    const topDeals = [...summaries]
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    res.json({
      totalDeals: summaries.length,
      activeDeals: active.length,
      totalPipelineBasis,
      totalUnits,
      avgScore,
      avgLeveredIrrPct,
      avgDevSpreadBps,
      strongAdvantageCount,
      stageBreakdown,
      marketExposure,
      benchmarks: [
        { label: "5Y US Treasury", value: "4.28%", delta: "-6 bps WoW" },
        { label: "SOFR 30-Day Avg", value: "4.35%", delta: "Flat" },
        { label: "Freddie Mac 5Y Agency", value: "6.35%", delta: "+185–210 bps" },
        { label: "Construction Debt (SOFR+)", value: "6.95%", delta: "+260 bps" },
        { label: "Sun Belt MF Exit Cap", value: "5.25%", delta: "-10 bps QoQ" },
      ],
      topDeals,
    });
  } catch (err) {
    next(err);
  }
});

// ── Deals CRUD ─────────────────────────────────────────────────────────
router.get("/deals", async (req, res, next) => {
  try {
    let summaries = await buildDealSummaries();

    const stage = typeof req.query.stage === "string" ? req.query.stage : "";
    const strategy =
      typeof req.query.strategy === "string" ? req.query.strategy : "";
    const market = typeof req.query.market === "string" ? req.query.market : "";
    const search =
      typeof req.query.search === "string"
        ? req.query.search.toLowerCase().trim()
        : "";

    if (stage && stage !== "all") {
      summaries = summaries.filter((d) => d.stage === stage);
    }
    if (strategy && strategy !== "all") {
      summaries = summaries.filter((d) => d.strategy === strategy);
    }
    if (market && market !== "all") {
      summaries = summaries.filter((d) =>
        d.market.toLowerCase().includes(market.toLowerCase()),
      );
    }
    if (search) {
      summaries = summaries.filter(
        (d) =>
          d.dealName.toLowerCase().includes(search) ||
          d.address.toLowerCase().includes(search) ||
          d.market.toLowerCase().includes(search) ||
          (d.sponsorName ?? "").toLowerCase().includes(search),
      );
    }

    res.json(summaries);
  } catch (err) {
    next(err);
  }
});

const brokerRuns = new Set<string>();
router.post("/intake/extract", async (req, res): Promise<void> => {
  const input = ExtractBrokerFileBody.safeParse(req.body);
  if (!input.success) {
    res
      .status(400)
      .json({
        error: "Choose readable files with up to 1.5 million characters each.",
      });
    return;
  }
  if (brokerRuns.size >= 6) {
    res.status(429).json({ error: "Intake is busy. Try again shortly." });
    return;
  }
  const run = crypto.randomUUID();
  brokerRuns.add(run);
  try {
    res.json(await extractBrokerFile(input.data));
  } catch {
    res
      .status(422)
      .json({
        error:
          "Could not verify extracted fields. Check the selected type or use a clean CSV with column headings.",
      });
  } finally {
    brokerRuns.delete(run);
  }
});
router.post("/intake/commit", async (req, res, next): Promise<void> => {
  const input = CommitBrokerPackageBody.safeParse(req.body);
  if (!input.success) {
    res
      .status(400)
      .json({
        error: inputError(input.error),
      });
    return;
  }
  const {
    deal: d,
    existingId,
    expectedUpdate,
    documents,
    requests,
  } = input.data;
  const a = d.assumptions;
  const issue = planError(a);
  const duplicateLabels =
    a.operatingPlan?.enabled &&
    new Set(a.operatingPlan.rentRoll.map((l) => l.label.trim().toLowerCase()))
      .size !== a.operatingPlan.rentRoll.length;
  if (
    duplicateLabels ||
    issue ||
    new Set(documents.map((x) => x.docType)).size !== documents.length ||
    !(
      a.holdYears >= 3 &&
      a.holdYears <= 10 &&
      Number.isInteger(a.holdYears) &&
      a.exitCapPct >= 3 &&
      a.ltcPct >= 0 &&
      a.ltcPct < 100 &&
      a.ratePct >= 0 &&
      a.askingPrice > 0 &&
      a.units > 0 &&
      Number.isInteger(a.units) &&
      a.totalSqft > 0 &&
      a.marketRent > 0 &&
      a.currentRent >= 0 &&
      a.hardCosts >= 0 &&
      a.vacancyPct >= 0 &&
      a.vacancyPct + a.concessionsPct <= 100 &&
      a.opexRatioPct >= 0 &&
      a.opexRatioPct <= 100
    )
  ) {
    res
      .status(400)
      .json({
        error:
          issue ||
          "Check property values, vacancy, expenses and duplicate document types.",
      });
    return;
  }
  const id = existingId ?? `deal-${crypto.randomUUID()}`;
  try {
    const saved = await db.transaction(async (tx) => {
      if (existingId) {
        const [prior] = await tx
          .select()
          .from(dealsTable)
          .where(inFirm(dealsTable, eq(dealsTable.id, id)))
          .for("update");
        if (!prior || prior.updatedAt.toISOString() !== expectedUpdate)
          return false;
        await tx
          .update(dealsTable)
          .set({ assumptions: a, updatedAt: new Date() })
          .where(inFirm(dealsTable, eq(dealsTable.id, id)));
      } else await tx.insert(dealsTable).values(owned({ ...d, id, stage: "intake" }));
      await tx
        .insert(dealDocumentsTable)
        .values(
          owned(documents.map(
            ({
              leases,
              costs,
              dealName,
              address,
              market,
              totalSqft,
              ...doc
            }) => ({
              ...doc,
              id: `doc-${crypto.randomUUID()}`,
              dealId: id,
              rawContent: JSON.stringify({
                leases,
                costs,
                dealName,
                address,
                market,
                totalSqft,
              }),
            }),
          )),
        );
      const previous = await tx
        .select()
        .from(ddChecklistItemsTable)
        .where(inFirm(ddChecklistItemsTable, eq(ddChecklistItemsTable.dealId, id)));
      const fresh = [...new Set(requests)].filter(
        (t) => !previous.some((x) => x.title === t),
      );
      if (fresh.length)
        await tx
          .insert(ddChecklistItemsTable)
          .values(
            owned(fresh.map((title) => ({
              id: `dd-${crypto.randomUUID()}`,
              dealId: id,
              title,
              category: title.includes("lender")
                ? "debt"
                : title.includes("renovation")
                  ? "physical"
                  : "financial",
              owner: "Acquisitions",
              status: title.startsWith("P1") ? "flagged" : "open",
              notes:
                "Broker package · " +
                documents.map((d) => d.fileName).join(", "),
            }))),
          );
      return true;
    });
    if (!saved) {
      res
        .status(409)
        .json({
          error:
            "Deal changed since intake began. Reload and review the latest assumptions.",
        });
      return;
    }
    res.json(await assembleDealDetail(id));
  } catch (err) {
    next(err);
  }
});

router.post("/deals", async (req, res, next) => {
  try {
    const parsed = CreateDealBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: inputError(parsed.error) });
      return;
    }
    const id = `deal-${crypto.randomUUID()}`;
    const d = parsed.data;
    if(d.stage==='ic_approved'||d.stage==='closed'){res.status(403).json({error:'Committee approval required.'});return;}
    const issue = d.assumptions && planError(d.assumptions);
    if(issue){res.status(400).json({error:issue});return;}
    await db.transaction(async (tx) => {
      await tx.insert(dealsTable).values(owned({
        id,
        dealName: d.dealName,
        address: d.address,
        market: d.market,
        submarket: d.submarket ?? null,
        assetType: d.assetType,
        strategy: d.strategy,
        stage: d.stage ?? "intake",
        sponsorName: d.sponsorName ?? null,
        brokerName: d.brokerName ?? null,
        buyBoxId: d.buyBoxId ?? null,
        notes: d.notes ?? null,
        assumptions: d.assumptions,
      }));

      // Auto-seed starter institutional due diligence checklist items
      await tx.insert(ddChecklistItemsTable).values(owned([
        {
          id: `dd-${crypto.randomUUID()}`,
          dealId: id,
          category: "financial",
          title: "Verify T-12 operating statements vs. OM pro forma",
          status: "open",
          owner: "Acquisitions",
          dueDate: null,
          notes: null,
        },
        {
          id: `dd-${crypto.randomUUID()}`,
          dealId: id,
          category: "physical",
          title: "Complete PCA & hard cost / renovation scope review",
          status: "open",
          owner: "Construction",
          dueDate: null,
          notes: null,
        },
        {
          id: `dd-${crypto.randomUUID()}`,
          dealId: id,
          category: "debt",
          title: "Confirm agency / construction lender term sheet & DSCR sizing",
          status: "open",
          owner: "Capital Markets",
          dueDate: null,
          notes: null,
        },
      ]));
    });

    const detail = await assembleDealDetail(id);
    res.status(201).json(detail);
  } catch (err) {
    next(err);
  }
});

router.post("/deals/compare", async (req, res, next) => {
  try {
    const parsed = CompareDealsBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: inputError(parsed.error) });
      return;
    }
    const details = (
      await Promise.all(parsed.data.dealIds.map((id) => assembleDealDetail(id)))
    ).filter((d): d is NonNullable<typeof d> => d !== null);

    if (details.length < 2) {
      res.status(400).json({ error: "Select at least 2 valid deals to compare." });
      return;
    }

    const sorted = [...details].sort(
      (a, b) => b.report.scores.total - a.report.scores.total,
    );
    const winner = sorted[0];
    const runnerUp = sorted[1];

    res.json({
      deals: details,
      winnerId: winner.id,
      summaryNote: `${winner.dealName} leads on risk-adjusted Buy Box score (${winner.report.scores.total}/100 vs. ${runnerUp.dealName} at ${runnerUp.report.scores.total}/100), delivering ${winner.report.metrics.leveredIrrPct.toFixed(1)}% Levered IRR, ${winner.report.metrics.equityMultiple.toFixed(2)}x EMx, and +${winner.report.metrics.devSpreadBps} bps YoC development spread.`,
    });
  } catch (err) {
    next(err);
  }
});

router.get("/deals/:id", async (req, res, next) => {
  try {
    const detail = await assembleDealDetail(req.params.id);
    if (!detail) {
      res.status(404).json({ error: "Deal not found" });
      return;
    }
    res.json(detail);
  } catch (err) {
    next(err);
  }
});

export type SavedDeal = NonNullable<Awaited<ReturnType<typeof assembleDealDetail>>>;
const reviews = new Set<string>();
let starts: number[] = [];
router.post("/deals/:id/review", async (req, res): Promise<void> => {
  const params = ReviewDealParams.safeParse(req.params);
  const input = ReviewDealBody.safeParse(req.body);
  if (!params.success || !input.success) {
    res.status(400).json({error:"Invalid review request"}); return;
  }
  const deal = await assembleDealDetail(params.data.id);
  if (!deal) { res.status(404).json({error:"Deal not found"}); return; }
  starts = starts.filter(t => Date.now()-t < 60000);
  if (starts.length >= 12 || reviews.has(deal.id)) {
    res.status(429).json({error:"Review busy. Try again in a minute."}); return;
  }
  reviews.add(deal.id);
  starts.push(Date.now());
  try {
    res.json(await review(deal, input.data));
  } catch (err) {
    req.log.warn({kind:err instanceof Error ? err.name : 'Unknown'},"Deal review unavailable");
    res.status(502).json({error:"Could not produce a cited review. Please retry."});
  } finally { reviews.delete(deal.id); }
});

router.patch("/deals/:id", async (req, res, next) => {
  try {
    const parsed = UpdateDealBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: inputError(parsed.error) });
      return;
    }
    const [existing] = await db
      .select()
      .from(dealsTable)
      .where(inFirm(dealsTable, eq(dealsTable.id, req.params.id)));
    if (!existing) {
      res.status(404).json({ error: "Deal not found" });
      return;
    }
    const u = parsed.data;
    if(u.stage==='closed'||u.stage==='ic_approved'){
      if(u.stage==='closed' && Object.keys(u).length===1 && await closeApproved(req,existing.id,assembleDealDetail)){
        res.json(await assembleDealDetail(existing.id));return;
      }
      res.status(403).json({error:'A current approval and final approver account are required to close.'});return;
    }
    const issue = u.assumptions && planError(u.assumptions);
    if(issue){res.status(400).json({error:issue});return;}
    await db
      .update(dealsTable)
      .set({
        ...(u.dealName !== undefined ? { dealName: u.dealName } : {}),
        ...(u.address !== undefined ? { address: u.address } : {}),
        ...(u.market !== undefined ? { market: u.market } : {}),
        ...(u.submarket !== undefined ? { submarket: u.submarket } : {}),
        ...(u.assetType !== undefined ? { assetType: u.assetType } : {}),
        ...(u.strategy !== undefined ? { strategy: u.strategy } : {}),
        ...(u.stage !== undefined ? { stage: u.stage } : {}),
        ...(u.sponsorName !== undefined ? { sponsorName: u.sponsorName } : {}),
        ...(u.brokerName !== undefined ? { brokerName: u.brokerName } : {}),
        ...(u.buyBoxId !== undefined ? { buyBoxId: u.buyBoxId } : {}),
        ...(u.notes !== undefined ? { notes: u.notes } : {}),
        ...(u.assumptions !== undefined ? { assumptions: u.assumptions } : {}),
        updatedAt: new Date(),
      })
      .where(inFirm(dealsTable, eq(dealsTable.id, req.params.id)));

    const detail = await assembleDealDetail(req.params.id);
    res.json(detail);
  } catch (err) {
    next(err);
  }
});

router.delete("/deals/:id", async (req, res, next) => {
  try {
    const id=req.params.id;
    const status=await db.transaction(async tx=>{
      const [existing]=await tx.select().from(dealsTable).where(inFirm(dealsTable, eq(dealsTable.id,id))).for('update');
      if(!existing)return 404;
      const [signed]=await tx.select({id:learningTable.id}).from(learningTable).where(inFirm(learningTable, and(eq(learningTable.kind,'committee'),eq(learningTable.dealId,id)))).limit(1);
      if(signed)return 409;
      await tx.delete(dealsTable).where(inFirm(dealsTable, eq(dealsTable.id,id)));return 200;
    });
    if(status===200)res.json({deleted:true,id});else res.status(status).json({error:status===409?'Committee records are retained. Mark this deal passed instead.':'Deal not found'});
  } catch (err) {
    next(err);
  }
});

router.post("/deals/:id/underwrite", async (req, res, next) => {
  try {
    const parsed = RunUnderwritingBody.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: inputError(parsed.error) });
      return;
    }
    const [deal] = await db
      .select()
      .from(dealsTable)
      .where(inFirm(dealsTable, eq(dealsTable.id, req.params.id)));
    if (!deal) {
      res.status(404).json({ error: "Deal not found" });
      return;
    }
    const [allDeals, allBuyBoxes, documents, comps] = await Promise.all([
      db.select().from(dealsTable).where(inFirm(dealsTable)),
      db.select().from(buyBoxesTable).where(inFirm(buyBoxesTable)),
      db
        .select(documentColumns)
        .from(dealDocumentsTable)
        .where(inFirm(dealDocumentsTable, eq(dealDocumentsTable.dealId, deal.id))).orderBy(desc(dealDocumentsTable.uploadedAt),dealDocumentsTable.id),
      db
        .select()
        .from(dealCompsTable)
        .where(inFirm(dealCompsTable, eq(dealCompsTable.dealId, deal.id))),
    ]);

    const issue = parsed.data.assumptionsOverride && planError(parsed.data.assumptionsOverride);
    if(issue){res.status(400).json({error:issue});return;}
    const buyBox = await resolveBuyBox(
      parsed.data.buyBoxId ?? deal.buyBoxId,
      deal.strategy,
      allBuyBoxes,
    );
    const report = buildUnderwritingReport({
      deal,
      assumptionsOverride: parsed.data.assumptionsOverride,
      buyBox,
      documents,
      allDeals,
      compsCount: comps.length,
    });
    res.json(report);
  } catch (err) {
    next(err);
  }
});

// ── AI Document Ingestion & Reconciliation ─────────────────────────────
router.post("/deals/:id/documents/parse", async (req, res, next) => {
  try {
    const parsed = ParseDealDocumentBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: inputError(parsed.error) });
      return;
    }
    const [deal] = await db
      .select()
      .from(dealsTable)
      .where(inFirm(dealsTable, eq(dealsTable.id, req.params.id)));
    if (!deal) {
      res.status(404).json({ error: "Deal not found" });
      return;
    }

    const { docType, fileName, rawContent, applyToAssumptions } = parsed.data;
    if(applyToAssumptions && deal.assumptions.operatingPlan?.enabled){res.status(400).json({error:"Review inputs manually when using the monthly plan."}); return;}
    const extracted = await parseRealEstateDocument(docType, fileName, rawContent);

    // Validate extraction independently from storage. Missing values stay null,
    // and valid zeroes must not be mistaken for missing fields.
    const fields = Object.fromEntries(Object.entries(extracted).filter(([,v])=>v!==null));
    const checked = ExtractBrokerFileResponse.safeParse({ ...fields, docType, fileName, leases:[], costs:[] });
    if (!checked.success) {
      res.status(422).json({error: inputError(checked.error)});
      return;
    }
    const a = deal.assumptions;
    const merged = {
      ...a,
      units: extracted.extractedUnits ?? a.units,
      askingPrice: extracted.extractedAskingPrice ?? a.askingPrice,
      currentRent: extracted.extractedInPlaceRent ?? a.currentRent,
      marketRent: extracted.extractedMarketRent ?? a.marketRent,
      opexRatioPct: extracted.extractedOpexRatioPct ?? a.opexRatioPct,
      vacancyPct: extracted.extractedVacancyPct ?? a.vacancyPct,
    };
    if (applyToAssumptions) {
      const validation = CreateDealBody.shape.assumptions.safeParse(merged);
      const issue = validation.success ? planError(merged) : inputError(validation.error);
      if (issue) { res.status(422).json({error:issue}); return; }
    }
    // AI latency occurs outside the transaction. Never overwrite an intervening edit.
    const saved = await db.transaction(async (tx) => {
      const [current] = await tx.select().from(dealsTable)
        .where(inFirm(dealsTable, eq(dealsTable.id, deal.id))).for("update");
      if (!current || (applyToAssumptions && (current.updatedAt.getTime() !== deal.updatedAt.getTime() ||
          JSON.stringify(current.assumptions) !== JSON.stringify(a)))) return false;
      await tx.insert(dealDocumentsTable).values(owned({
        id: `doc-${crypto.randomUUID()}`, dealId: deal.id, docType, fileName, rawContent, ...extracted,
      }));
      if (applyToAssumptions) await tx.update(dealsTable)
        .set({ assumptions: merged, updatedAt: new Date() })
        .where(inFirm(dealsTable, eq(dealsTable.id, deal.id)));
      return true;
    });
    if (!saved) {
      res.status(409).json({error:"Deal changed during extraction. Reload and review before applying values."});
      return;
    }

    const detail = await assembleDealDetail(deal.id);
    res.status(201).json(detail);
  } catch (err) {
    next(err);
  }
});

router.delete("/deals/:id/documents/:docId", async (req, res, next) => {
  try {
    await db
      .delete(dealDocumentsTable)
      .where(inFirm(dealDocumentsTable, and(eq(dealDocumentsTable.id, req.params.docId),eq(dealDocumentsTable.dealId,req.params.id))));
    const detail = await assembleDealDetail(req.params.id);
    if (!detail) {
      res.status(404).json({ error: "Deal not found" });
      return;
    }
    res.json(detail);
  } catch (err) {
    next(err);
  }
});

// ── Due Diligence Checklist ────────────────────────────────────────────
router.post("/deals/:id/checklist", async (req, res, next) => {
  try {
    const parsed = CreateChecklistItemBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: inputError(parsed.error) });
      return;
    }
    const id = `dd-${crypto.randomUUID()}`;
    const [inserted] = await db
      .insert(ddChecklistItemsTable)
      .values(owned({
        id,
        dealId: req.params.id,
        category: parsed.data.category,
        title: parsed.data.title,
        status: "open",
        owner: parsed.data.owner ?? "Acquisitions",
        dueDate: parsed.data.dueDate ?? null,
        notes: parsed.data.notes ?? null,
      }))
      .returning();

    res.status(201).json(inserted);
  } catch (err) {
    next(err);
  }
});

router.patch("/deals/:id/checklist/:itemId", async (req, res, next) => {
  try {
    const parsed = UpdateChecklistItemBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: inputError(parsed.error) });
      return;
    }
    const u = parsed.data;
    const [updated] = await db
      .update(ddChecklistItemsTable)
      .set({
        ...(u.status !== undefined ? { status: u.status } : {}),
        ...(u.owner !== undefined ? { owner: u.owner } : {}),
        ...(u.dueDate !== undefined ? { dueDate: u.dueDate } : {}),
        ...(u.notes !== undefined ? { notes: u.notes } : {}),
      })
      .where(inFirm(ddChecklistItemsTable, and(eq(ddChecklistItemsTable.id, req.params.itemId),eq(ddChecklistItemsTable.dealId,req.params.id))))
      .returning();

    if (!updated) {
      res.status(404).json({ error: "Checklist item not found" });
      return;
    }
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// ── Verified Comps ─────────────────────────────────────────────────────
router.post("/deals/:id/comps", async (req, res, next) => {
  try {
    const parsed = AddDealCompBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: inputError(parsed.error) });
      return;
    }
    const id = `comp-${crypto.randomUUID()}`;
    const [inserted] = await db
      .insert(dealCompsTable)
      .values(owned({
        id,
        dealId: req.params.id,
        address: parsed.data.address,
        distanceMi: parsed.data.distanceMi,
        units: parsed.data.units,
        yearBuilt: parsed.data.yearBuilt,
        pricePerUnit: parsed.data.pricePerUnit,
        capRatePct: parsed.data.capRatePct,
        avgRent: parsed.data.avgRent,
        saleDate: parsed.data.saleDate,
        source: parsed.data.source ?? "Verified Comp",
      }))
      .returning();

    res.status(201).json(inserted);
  } catch (err) {
    next(err);
  }
});

router.delete("/deals/:id/comps/:compId", async (req, res, next) => {
  try {
    await db
      .delete(dealCompsTable)
      .where(inFirm(dealCompsTable, and(eq(dealCompsTable.id, req.params.compId),eq(dealCompsTable.dealId,req.params.id))));
    res.json({ deleted: true, id: req.params.compId });
  } catch (err) {
    next(err);
  }
});

// ── Institutional Exports: IC Memo + LOI & Live-Formula Excel (.xlsx) ─
router.get("/deals/:id/export/ic-memo", async (req, res, next) => {
  try {
    const detail = await assembleDealDetail(req.params.id);
    if (!detail) {
      res.status(404).json({ error: "Deal not found" });
      return;
    }
    const [deal] = await db
      .select()
      .from(dealsTable)
      .where(inFirm(dealsTable, eq(dealsTable.id, req.params.id)));
    const memo = generateIcMemoAndLoi(deal, detail.report);
    res.json(memo);
  } catch (err) {
    next(err);
  }
});

router.get("/deals/:id/export/excel", async (req, res, next) => {
  try {
    const detail = await assembleDealDetail(req.params.id);
    if (!detail) {
      res.status(404).json({ error: "Deal not found" });
      return;
    }
    const [deal] = await db
      .select()
      .from(dealsTable)
      .where(inFirm(dealsTable, eq(dealsTable.id, req.params.id)));
    const buf = await buildExcelUnderwritingModel(deal, detail.report);
    const safeName = deal.dealName
      .replace(/[^a-zA-Z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="ACQ4_${safeName}_Model.xlsx"`,
    );
    res.send(buf);
  } catch (err) {
    next(err);
  }
});

// ── Buy Box Governance ─────────────────────────────────────────────────
router.get("/buy-boxes", async (_req, res, next) => {
  try {
    const rows = await db
      .select()
      .from(buyBoxesTable).where(inFirm(buyBoxesTable))
      .orderBy(desc(buyBoxesTable.isDefault), desc(buyBoxesTable.updatedAt));
    res.json(rows.map(serializeBuyBox));
  } catch (err) {
    next(err);
  }
});

// A transaction-scoped lock also serializes the first two inserts into an empty firm.
async function lockDefaults(tx: Pick<typeof db, "execute">) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${principal().firm}, 23))`);
}

router.post("/buy-boxes", async (req, res, next) => {
  try {
    const parsed = CreateBuyBoxBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: inputError(parsed.error) });
      return;
    }
    const b = parsed.data;
    const id = `bb-${crypto.randomUUID()}`;
    const inserted = await db.transaction(async tx => {
      if (b.isDefault) {
        await lockDefaults(tx);
        await tx.update(buyBoxesTable).set({ isDefault: false })
          .where(inFirm(buyBoxesTable, eq(buyBoxesTable.isDefault,true)));
      }
      const [row] = await tx.insert(buyBoxesTable).values(owned({id,...b,
        maxMarketConcentrationCount:b.maxMarketConcentrationCount ?? 5,
        maxAssetTypeConcentrationCount:b.maxAssetTypeConcentrationCount ?? 8,
        strongAdvantageScore:b.strongAdvantageScore ?? 72,
        negotiateScore:b.negotiateScore ?? 52,
        isDefault:b.isDefault ?? false,
      })).returning();
      return row;
    });
    res.status(201).json(serializeBuyBox(inserted));
  } catch (err) {
    next(err);
  }
});

router.patch("/buy-boxes/:id", async (req, res, next) => {
  try {
    if (req.params.id.startsWith("policy-")) { res.status(409).json({error:"Create a new policy version in Learning."}); return; }
    const parsed = UpdateBuyBoxBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: inputError(parsed.error) });
      return;
    }
    const u = parsed.data;
    const target = inFirm(buyBoxesTable, eq(buyBoxesTable.id, req.params.id));
    const updated = await db.transaction(async tx => {
      if (u.isDefault !== undefined) await lockDefaults(tx);
      const [existing] = await tx.select().from(buyBoxesTable).where(target).for("update");
      if (!existing) return undefined;
      if (u.isDefault) await tx.update(buyBoxesTable).set({isDefault:false})
        .where(inFirm(buyBoxesTable, eq(buyBoxesTable.isDefault,true)));
      const [row] = await tx.update(buyBoxesTable).set({...u, updatedAt:new Date()})
        .where(target).returning();
      if (!row) throw new Error("Buy box update failed");
      return row;
    });
    if (!updated) {
      res.status(404).json({ error: "Buy box not found" });
      return;
    }
    res.json(serializeBuyBox(updated));
  } catch (err) {
    next(err);
  }
});


export default router;
