import { markPortfolioChanged, refreshDeal } from "@/lib/refresh";
import {validationMessage} from "@/lib/validation";
import {marketKey} from "@/lib/market";
import {Partnership,partnershipIssue} from "@/components/partnership";
import {MonthlyPlan,monthlyIssue} from "@/components/monthly-plan";
import { BidCalculator } from "@/components/bid-calculator";
import { DealAnalyst } from "@/components/deal-analyst";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useGetDeal, getGetDealQueryKey, useUpdateDeal, useRunUnderwriting, useListBuyBoxes, getListDealsQueryKey, getGetPortfolioSummaryQueryKey } from "@workspace/api-client-react";
import type { DealAssumptions, DealStage, UnderwritingReport } from "@workspace/api-client-react";
import { ArrowLeft, FileSpreadsheet, FileText, FlaskConical, Save, RotateCcw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Btn, ErrorState, Sk, Stat } from "@/components/ui-kit";
import { VerdictPanel, DcfPanel, WaterfallPanel, ScenarioPanel, DocsPanel, CompsPanel, ChecklistPanel, ExportDialog } from "@/components/deal-panels";
import { usd, pct, bps, mult, STAGES, STAGE_LABEL, STRATEGY_LABEL, ASSET_LABEL } from "@/lib/fmt";
import { cn } from "@/lib/utils";

const GROUPS: [string, [Exclude<keyof DealAssumptions,"operatingPlan"|"partnership">, string][]][] = [
  ["Basis", [["askingPrice", "Asking price"], ["landOrArvValue", "Land / ARV"], ["hardCosts", "Hard costs"], ["softCostsPct", "Soft costs %"], ["contingencyPct", "Contingency %"], ["closingCostPct", "Closing %"]]],
  ["Physical", [["units", "Units"], ["totalSqft", "Total SF"]]],
  ["Revenue", [["currentRent", "In-place rent"], ["marketRent", "Market rent"], ["vacancyPct", "Vacancy %"], ["concessionsPct", "Concessions %"], ["ancillaryPct", "Ancillary %"], ["rentGrowthPct", "Rent growth %"]]],
  ["Expense", [["opexRatioPct", "OpEx ratio %"], ["opexGrowthPct", "OpEx growth %"], ["capexReservePerUnit", "CapEx res/unit"]]],
  ["Exit", [["holdYears", "Hold yrs"], ["exitCapPct", "Exit cap %"], ["dispositionCostPct", "Disposition %"]]],
  ["Debt", [["ltcPct", "LTC %"], ["maxLtvPct", "Max LTV %"], ["ratePct", "Rate %"], ["amortYears", "Amort yrs"], ["ioMonths", "IO months"], ["minDscr", "Min DSCR"], ["minDebtYieldPct", "Min DY %"]]],
  ["Waterfall", [["lpEquitySplitPct", "LP equity %"], ["prefReturnPct", "Pref %"], ["hurdle1IrrPct", "Hurdle 1 IRR"], ["hurdle1LpSplitPct", "H1 LP split"], ["hurdle2IrrPct", "Hurdle 2 IRR"], ["hurdle2LpSplitPct", "H2 LP split"]]],
];
const TABS = [["verdict", "Verdict"], ["dcf", "DCF & Debt"], ["waterfall", "Waterfall"], ["scenarios", "Scenarios"], ["docs", "Docs & Verification"], ["comps", "Comps"], ["checklist", "Diligence"]] as const;

// Immutable edits share untouched schedules. Stop as soon as an edited value differs.
function sameInputs(a:unknown,b:unknown):boolean {
  if(Object.is(a,b)) return true;
  if(!a || !b || typeof a!=="object" || typeof b!=="object" || Array.isArray(a)!==Array.isArray(b)) return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length && keys.every(k=>Object.hasOwn(b,k) && sameInputs(Reflect.get(a,k),Reflect.get(b,k)));
}
export default function DealPage() {
  const [,navigate]=useLocation();
  const { id = "" } = useParams<{ id: string }>();
  const { data: deal, isLoading, isError, refetch } = useGetDeal(id, { query: { enabled: !!id, queryKey: getGetDealQueryKey(id) } });
  const { data: boxes } = useListBuyBoxes();
  const update = useUpdateDeal();
  const run = useRunUnderwriting();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("verdict");
  const [a, setA] = useState<DealAssumptions | null>(null);
  const [preview, setPreview] = useState<UnderwritingReport | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [pulse, setPulse] = useState(0);
  const init = useRef<string | null>(null);

  useEffect(() => { if (deal && init.current !== deal.id) { init.current = deal.id; setA(deal.assumptions); setPreview(null); } }, [deal]);

  const dirty = useMemo(() => !!deal && !!a && !sameInputs(a,deal.assumptions),[a,deal?.assumptions]);
  const reviewKey=useMemo(()=>deal ? JSON.stringify([id,deal.updatedAt,deal.documents,deal.comps,deal.checklist,deal.report.buyBoxVersion,deal.report.metrics,deal.report.portfolioChecks,deal.report.bidAnalysis]) : id,[id,deal]);
  if (isError) return <ErrorState title="Deal file unavailable" message="This deal may have been removed, or the underwriting service is unreachable." onRetry={() => refetch()} />;
  if (isLoading || !deal || !a) return (
    <div className="space-y-4"><Sk className="h-4 w-40" /><Sk className="h-12 w-2/3" /><Sk className="h-20" /><div className="grid lg:grid-cols-[300px_1fr] gap-5"><Sk className="h-[600px]" /><Sk className="h-[600px]" /></div></div>);

  const r = preview ?? deal.report;
  const m = r.metrics;

  const after = (msg: string) => { markPortfolioChanged(qc); void refreshDeal(qc,id); setPulse((p) => p + 1); toast({ title: msg }); };
  const patch = (data: Parameters<typeof update.mutate>[0]["data"], msg: string) => update.mutate({ id, data }, { onSuccess: (d) => { qc.setQueryData(getGetDealQueryKey(id), d); setPreview(null); setA(d.assumptions); after(msg); }, onError: e => toast({ title: "Save failed", description: validationMessage(e), variant: "destructive" }) });
  const busy = run.isPending || update.isPending;
  const reset = () => { setA(deal.assumptions); setPreview(null); };
  const change = (next:DealAssumptions) => { setPreview(null); setA(next); };
  const issue = partnershipIssue(a)||monthlyIssue(a);
  const warn = () => toast({title:"Check deal assumptions",description:issue,variant:"destructive"});
  const save = () => issue ? warn() : patch({ assumptions: a }, "Saved · re-underwritten");
  const runPreview = () => issue ? warn() : run.mutate({ id, data: { assumptionsOverride: a, buyBoxId: deal.buyBoxId ?? undefined } }, { onError: e => toast({title:"Could not calculate bid",description:validationMessage(e),variant:"destructive"}), onSuccess: (rep) => { setPreview(rep); setPulse((p) => p + 1); toast({ title: "Scenario run", description: `${rep.verdict} · IRR ${pct(rep.metrics.leveredIrrPct)} (unsaved)` }); } });
  const excel = async () => {
    try {
      const res = await fetch(`${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/deals/${id}/export/excel`, { credentials: "include" });
      if (!res.ok) throw new Error();
      const b = await res.blob(); const u = URL.createObjectURL(b); const el = document.createElement("a"); el.href = u; el.download = `${deal.dealName.replace(/\s+/g, "_")}_ACQ4_Model.xlsx`; el.click(); URL.revokeObjectURL(u);
      toast({ title: "Model downloaded", description: "Live-formula workbook" });
    } catch { toast({ title: "Excel export failed", variant: "destructive" }); }
  };

  return (
    <>
      <Link href="/pipeline" className="inline-flex items-center gap-1 text-[10.5px] font-mono uppercase tracking-[0.14em] text-muted-foreground hover:text-signal" data-testid="link-back"><ArrowLeft className="h-3 w-3" />Pipeline Registry</Link>
      <div className="flex flex-wrap items-end justify-between gap-4 mt-2 pb-4 border-b-2 border-ink">
        <div className="min-w-0">
          <div className="eyebrow">{r.refNo} · {ASSET_LABEL[deal.assetType]} · {STRATEGY_LABEL[deal.strategy]} · {deal.market}{deal.submarket ? ` / ${deal.submarket}` : ""}</div>
          <h1 className="font-display text-3xl md:text-5xl leading-[0.96] mt-1" data-testid="text-deal-name">{deal.dealName}</h1>
          <div className="font-mono text-[11px] text-muted-foreground mt-1.5 uppercase tracking-wider">{deal.address}{deal.sponsorName ? ` · SPONSOR ${deal.sponsorName}` : ""}{deal.brokerName ? ` · BROKER ${deal.brokerName}` : ""}</div>
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-2">
          <select data-testid="select-stage" className="field !w-auto max-w-full font-mono text-xs" value={deal.stage} disabled={busy || dirty} onChange={(e) => patch({ stage: e.target.value as DealStage }, `Moved to ${STAGE_LABEL[e.target.value]}`)}>
            {STAGES.map((s) => <option disabled={s==="ic_approved"||s==="closed"} key={s} value={s}>{STAGE_LABEL[s]}</option>)}
          </select>
          <select data-testid="select-buybox" className="field !w-auto max-w-full font-mono text-xs" value={deal.buyBoxId ?? ""} disabled={busy || dirty} onChange={(e) => patch({ buyBoxId: e.target.value || null }, "Buy box applied · re-underwritten")}>
            <option value="">Default buy box</option>{boxes?.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.versionTag})</option>)}
          </select>
          <Btn variant="ink" disabled={busy||dirty} onClick={()=>navigate(`/committee/${id}`)}>IC review</Btn>
          <Btn variant="line" disabled={busy||dirty} onClick={()=>navigate(`/learning/${id}?decision=1`)}>Record decision</Btn>
          <Btn variant="line" disabled={busy||dirty} onClick={()=>navigate(`/risk/${id}`)}>Monte Carlo</Btn>
          <Btn disabled={busy||dirty} onClick={()=>navigate(`/execution/${id}`)}>Execution</Btn>
          {marketKey(deal.market)&&<Btn variant="line" disabled={busy||dirty} onClick={()=>navigate(`/markets/${marketKey(deal.market)}?deal=${id}`)}>Market check</Btn>}
          <Btn variant="line" disabled={busy||dirty} onClick={()=>navigate(`/intake/${id}`)}>Broker package</Btn>
          <Btn variant="line" onClick={() => setExportOpen(true)} disabled={dirty || busy} data-testid="button-export-memo"><FileText className="h-3.5 w-3.5" />IC Memo / LOI</Btn>
          <Btn variant="ink" onClick={excel} disabled={dirty || busy} data-testid="button-export-excel"><FileSpreadsheet className="h-3.5 w-3.5" />Excel Model</Btn>
        </div>
      </div>

      {/* Stage Rail */}
      <div className="flex mt-3 mb-4 overflow-x-auto">
        {STAGES.filter((s) => s !== "passed").map((s, i, arr) => { const idx = arr.indexOf(deal.stage as (typeof arr)[number]); const on = deal.stage !== "passed" && i <= idx; return (
          <button key={s} data-testid={`rail-stage-${s}`} disabled={busy || dirty} onClick={() => patch({ stage: s }, `Moved to ${STAGE_LABEL[s]}`)} className={cn("flex-1 min-w-[90px] text-left py-1.5 px-2 border-t-[3px] text-[10px] font-mono uppercase tracking-[0.14em] transition-colors", on ? "border-gold text-foreground font-semibold" : "border-border text-muted-foreground hover:border-ink/50")}>{String(i + 1).padStart(2, "0")} {STAGE_LABEL[s]}</button>); })}
      </div>

      {/* Monarch Obsidian Verdict Standing Banner */}
      <div key={pulse} className={cn("obsidian-band px-5 py-4 mb-4 flex flex-wrap items-center justify-between gap-4", pulse > 0 && "flash")}>
        <div>
          <div className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-sidebar-foreground/60">
            {preview ? "UNSAVED SCENARIO PREVIEW" : dirty ? "SAVED DEAL · RECALCULATE AFTER EDITS" : "UNDERWRITING STANDING CONFIRMED"}
          </div>
          <div data-testid="status-verdict" className={cn("font-display text-2xl md:text-3xl tracking-[0.04em] mt-0.5", r.verdict === "PASS" ? "text-red-400" : "text-gold")}>
            {r.verdict} — SCORE {r.scores.total} / 100
          </div>
          <div className="font-mono text-[10px] uppercase tracking-[0.15em] text-sidebar-foreground/65 mt-1">
            BUY BOX {r.buyBoxName} ({r.buyBoxVersion}) · CONFIDENCE {pct(r.modelConfidencePct, 0)}
          </div>
        </div>
        <div className="flex items-center gap-6">
          <div className="text-right">
            <div className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-sidebar-foreground/55">TARGET OFFER</div>
            <div className="num-display text-xl text-card mt-0.5">{m.targetOffer?usd(m.targetOffer):"No bid"}</div>
          </div>
          <div className="text-right border-l border-sidebar-border pl-6">
            <div className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-sidebar-foreground/55">LEVERED IRR</div>
            <div className="num-display text-xl text-gold mt-0.5">{pct(m.leveredIrrPct)}</div>
          </div>
        </div>
      </div>

      {/* Archival Metric Grid */}
      <div className="panel grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 mb-5">
        <Stat label="Levered IRR" value={pct(m.leveredIrrPct)} tone="gain" sub={`Unlev ${pct(m.unleveredIrrPct)}`} testid="text-irr" />
        <Stat label="Equity Multiple" value={mult(m.equityMultiple)} sub={`Avg CoC ${pct(m.avgCocPct)}`} />
        <Stat label="Yield-on-Cost" value={pct(m.stabilizedYocPct, 2)} sub={`Exit cap ${pct(m.exitCapPct, 2)}`} />
        <Stat label="Dev Spread" value={bps(m.devSpreadBps)} tone={m.devSpreadBps < 100 ? "signal" : "gold"} />
        <Stat label="Y1 DSCR" value={`${m.year1Dscr.toFixed(2)}x`} sub={`DY ${pct(m.year1DebtYieldPct, 2)}`} tone={m.year1Dscr < 1.25 ? "signal" : undefined} />
        <Stat label="Total Basis" value={usd(m.totalDevelopmentCost)} sub={`${usd(m.costPerUnit)}/unit`} />
        <Stat label="Residual Land" value={usd(m.residualLandValue)} sub={`Ask ${usd(deal.assumptions.askingPrice)}`} />
      </div>

      <p className="font-editorial text-[19px] italic mb-5 border-l-[3px] border-gold pl-4 text-foreground/90">“{r.verdictLine}”</p>

      <MonthlyPlan key={id} a={a} change={change} dirty={dirty} preview={!!preview} run={runPreview} save={save} reset={reset} busy={busy} flows={r.monthlyFlows}/>
      <Partnership key={`partnership-${id}`} a={a} change={change} w={r.waterfall} dirty={dirty} preview={!!preview} run={runPreview} save={save} reset={reset} busy={busy} issue={issue}/>
      <BidCalculator report={r} values={a} box={boxes?.find(b=>b.versionTag===r.buyBoxVersion)} change={change} solve={runPreview} save={save} reset={reset} dirty={dirty} preview={!!preview} busy={busy} />
      <DealAnalyst key={reviewKey} id={id} name={deal.dealName} unsaved={dirty || update.isPending} />

      <div className="grid lg:grid-cols-[290px_1fr] gap-5 items-start">
        <aside className="panel lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] flex flex-col">
          <div className="px-4 py-2.5 schedule-bar flex items-center justify-between">
            <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em]">Assumptions</div>
            {dirty && <span className="font-mono text-[9.5px] text-signal uppercase tracking-wider font-semibold">Modified</span>}
          </div>
          <div className="overflow-y-auto flex-1 px-4 py-2">
            {GROUPS.map(([g, fs]) => (
              <div key={g} className="py-2 border-b border-border last:border-0"><div className="eyebrow mb-1.5">{g}</div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">{fs.filter(([k])=>!a.operatingPlan?.enabled||!["currentRent","marketRent","opexRatioPct","hardCosts"].includes(k)).map(([k, l]) => (
                  <label key={k} className="block"><span className="text-[10px] text-muted-foreground">{a.operatingPlan?.enabled && k==="opexGrowthPct" ? "Reserve growth %" : l}</span>
                    <input data-testid={`input-assumption-${k}`} type="number" step="any" disabled={busy} value={a[k]} onChange={(e) => change({ ...a, [k]: Number(e.target.value) })}
                      className={cn("field num !py-1 !text-[12px]", a[k] !== deal.assumptions[k] && "!border-gold bg-gold/10")} /></label>))}</div></div>))}
          </div>
          <div className="p-3 border-t border-ink/80 grid grid-cols-3 gap-1.5 bg-muted/50">
            <Btn variant="ghost" disabled={(!dirty && !preview)||busy} onClick={reset} data-testid="button-reset"><RotateCcw className="h-3.5 w-3.5" /></Btn>
            <Btn variant="line" disabled={busy} onClick={runPreview} data-testid="button-run-scenario"><FlaskConical className="h-3.5 w-3.5" />{run.isPending ? "…" : "Test"}</Btn>
            <Btn variant="ink" disabled={!dirty || busy} onClick={save} data-testid="button-save-assumptions"><Save className="h-3.5 w-3.5" />{update.isPending ? "…" : "Save"}</Btn>
          </div>
        </aside>

        <div className="min-w-0">
          <div className="flex gap-0 border-b border-ink/80 mb-5 overflow-x-auto">
            {TABS.map(([k, l]) => (
              <button key={k} data-testid={`tab-${k}`} onClick={() => setTab(k)} className={cn("relative px-3.5 py-2.5 text-[11px] font-mono uppercase tracking-[0.12em] whitespace-nowrap transition-colors", tab === k ? "bg-ink text-card font-semibold" : "text-muted-foreground hover:text-foreground hover:bg-muted/60")}>
                {l}
              </button>))}
          </div>
          <div key={tab} className="rise">
            {tab === "verdict" && <VerdictPanel r={r} />}
            {tab === "dcf" && <DcfPanel r={r} />}
            {tab === "waterfall" && <WaterfallPanel r={r} />}
            {tab === "scenarios" && <ScenarioPanel r={r} />}
            {tab === "docs" && <DocsPanel key={String(!!deal.assumptions.operatingPlan?.enabled)} deal={deal} locked={dirty || busy} onApplied={d=>{qc.setQueryData(getGetDealQueryKey(id),d); setA(current=>current===a?d.assumptions:current); setPreview(null); qc.invalidateQueries({queryKey:getGetPortfolioSummaryQueryKey()});}}/>}
            {tab === "comps" && <CompsPanel deal={deal} />}
            {tab === "checklist" && <ChecklistPanel deal={deal} />}
          </div>
        </div>
      </div>
      <ExportDialog dealId={id} open={exportOpen} onOpenChange={setExportOpen} />
    </>
  );
}
