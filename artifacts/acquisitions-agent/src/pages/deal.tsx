import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useGetDeal, getGetDealQueryKey, useUpdateDeal, useRunUnderwriting, useListBuyBoxes, getListDealsQueryKey, getGetPortfolioSummaryQueryKey } from "@workspace/api-client-react";
import type { DealAssumptions, DealStage, UnderwritingReport } from "@workspace/api-client-react";
import { ArrowLeft, FileSpreadsheet, FileText, FlaskConical, Save, RotateCcw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Btn, ErrorState, Sk, Stat, Verdict } from "@/components/ui-kit";
import { VerdictPanel, DcfPanel, WaterfallPanel, ScenarioPanel, DocsPanel, CompsPanel, ChecklistPanel, ExportDialog } from "@/components/deal-panels";
import { usd, pct, bps, mult, STAGES, STAGE_LABEL, STRATEGY_LABEL, ASSET_LABEL } from "@/lib/fmt";
import { cn } from "@/lib/utils";

const GROUPS: [string, [keyof DealAssumptions, string][]][] = [
  ["Basis", [["askingPrice", "Asking price"], ["landOrArvValue", "Land / ARV"], ["hardCosts", "Hard costs"], ["softCostsPct", "Soft costs %"], ["contingencyPct", "Contingency %"], ["closingCostPct", "Closing %"]]],
  ["Physical", [["units", "Units"], ["totalSqft", "Total SF"]]],
  ["Revenue", [["currentRent", "In-place rent"], ["marketRent", "Market rent"], ["vacancyPct", "Vacancy %"], ["concessionsPct", "Concessions %"], ["ancillaryPct", "Ancillary %"], ["rentGrowthPct", "Rent growth %"]]],
  ["Expense", [["opexRatioPct", "OpEx ratio %"], ["opexGrowthPct", "OpEx growth %"], ["capexReservePerUnit", "CapEx res/unit"]]],
  ["Exit", [["holdYears", "Hold yrs"], ["exitCapPct", "Exit cap %"], ["dispositionCostPct", "Disposition %"]]],
  ["Debt", [["ltcPct", "LTC %"], ["maxLtvPct", "Max LTV %"], ["ratePct", "Rate %"], ["amortYears", "Amort yrs"], ["ioMonths", "IO months"], ["minDscr", "Min DSCR"], ["minDebtYieldPct", "Min DY %"]]],
  ["Waterfall", [["lpEquitySplitPct", "LP equity %"], ["prefReturnPct", "Pref %"], ["hurdle1IrrPct", "Hurdle 1 IRR"], ["hurdle1LpSplitPct", "H1 LP split"], ["hurdle2IrrPct", "Hurdle 2 IRR"], ["hurdle2LpSplitPct", "H2 LP split"]]],
];
const TABS = [["verdict", "Verdict"], ["dcf", "DCF & Debt"], ["waterfall", "Waterfall"], ["scenarios", "Scenarios"], ["docs", "Docs & Verification"], ["comps", "Comps"], ["checklist", "Diligence"]] as const;

export default function DealPage() {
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

  useEffect(() => { if (deal && init.current !== deal.id) { init.current = deal.id; setA(deal.assumptions); } }, [deal]);

  if (isError) return <ErrorState title="Deal file unavailable" message="This deal may have been removed, or the underwriting service is unreachable." onRetry={() => refetch()} />;
  if (isLoading || !deal || !a) return (
    <div className="space-y-4"><Sk className="h-4 w-40" /><Sk className="h-12 w-2/3" /><Sk className="h-20" /><div className="grid lg:grid-cols-[300px_1fr] gap-5"><Sk className="h-[600px]" /><Sk className="h-[600px]" /></div></div>);

  const r = preview ?? deal.report;
  const m = r.metrics;
  const dirty = JSON.stringify(a) !== JSON.stringify(deal.assumptions);
  const after = (msg: string) => { qc.invalidateQueries({ queryKey: getGetDealQueryKey(id) }); qc.invalidateQueries({ queryKey: getListDealsQueryKey() }); qc.invalidateQueries({ queryKey: getGetPortfolioSummaryQueryKey() }); setPulse((p) => p + 1); toast({ title: msg }); };
  const patch = (data: Parameters<typeof update.mutate>[0]["data"], msg: string) => update.mutate({ id, data }, { onSuccess: (d) => { qc.setQueryData(getGetDealQueryKey(id), d); setPreview(null); setA(d.assumptions); after(msg); }, onError: () => toast({ title: "Save failed", variant: "destructive" }) });
  const runPreview = () => run.mutate({ id, data: { assumptionsOverride: a, buyBoxId: deal.buyBoxId ?? undefined } }, { onSuccess: (rep) => { setPreview(rep); setPulse((p) => p + 1); toast({ title: "Scenario run", description: `${rep.verdict} · IRR ${pct(rep.metrics.leveredIrrPct)} (unsaved)` }); } });
  const excel = async () => {
    try {
      const res = await fetch(`${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/deals/${id}/export/excel`, { credentials: "include" });
      if (!res.ok) throw new Error();
      const b = await res.blob(); const u = URL.createObjectURL(b); const el = document.createElement("a"); el.href = u; el.download = `${deal.dealName.replace(/\s+/g, "_")}_ACQ3_Model.xlsx`; el.click(); URL.revokeObjectURL(u);
      toast({ title: "Model downloaded", description: "Live-formula workbook" });
    } catch { toast({ title: "Excel export failed", variant: "destructive" }); }
  };

  return (
    <>
      <Link href="/pipeline" className="inline-flex items-center gap-1 text-[11px] font-mono uppercase tracking-wider text-muted-foreground hover:text-signal" data-testid="link-back"><ArrowLeft className="h-3 w-3" />Pipeline</Link>
      <div className="flex flex-wrap items-end justify-between gap-4 mt-2 pb-4 border-b-2 border-ink">
        <div className="min-w-0">
          <div className="eyebrow">{r.refNo} · {ASSET_LABEL[deal.assetType]} · {STRATEGY_LABEL[deal.strategy]} · {deal.market}{deal.submarket ? ` / ${deal.submarket}` : ""}</div>
          <h1 className="font-display text-4xl md:text-5xl leading-none mt-1" data-testid="text-deal-name">{deal.dealName}</h1>
          <div className="text-[12px] text-muted-foreground mt-1">{deal.address}{deal.sponsorName ? ` · Sponsor ${deal.sponsorName}` : ""}{deal.brokerName ? ` · Broker ${deal.brokerName}` : ""}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select data-testid="select-stage" className="field !w-auto" value={deal.stage} disabled={update.isPending} onChange={(e) => patch({ stage: e.target.value as DealStage }, `Moved to ${STAGE_LABEL[e.target.value]}`)}>
            {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
          </select>
          <select data-testid="select-buybox" className="field !w-auto" value={deal.buyBoxId ?? ""} disabled={update.isPending} onChange={(e) => patch({ buyBoxId: e.target.value || null }, "Buy box applied · re-underwritten")}>
            <option value="">Default buy box</option>{boxes?.map((b) => <option key={b.id} value={b.id}>{b.name} {b.versionTag}</option>)}
          </select>
          <Btn variant="line" onClick={() => setExportOpen(true)} data-testid="button-export-memo"><FileText className="h-3.5 w-3.5" />IC Memo / LOI</Btn>
          <Btn variant="ink" onClick={excel} data-testid="button-export-excel"><FileSpreadsheet className="h-3.5 w-3.5" />Excel model</Btn>
        </div>
      </div>

      {/* stage rail */}
      <div className="flex mt-3 mb-4 overflow-x-auto">
        {STAGES.filter((s) => s !== "passed").map((s, i, arr) => { const idx = arr.indexOf(deal.stage as (typeof arr)[number]); const on = deal.stage !== "passed" && i <= idx; return (
          <button key={s} data-testid={`rail-stage-${s}`} onClick={() => patch({ stage: s }, `Moved to ${STAGE_LABEL[s]}`)} className={cn("flex-1 min-w-[90px] text-left py-1.5 px-2 border-t-[3px] text-[10px] font-mono uppercase tracking-wider transition-colors", on ? "border-signal text-foreground" : "border-border text-muted-foreground hover:border-ink/40")}>{String(i + 1).padStart(2, "0")} {STAGE_LABEL[s]}</button>); })}
      </div>

      <div key={pulse} className={cn("panel rule-top grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 mb-5", pulse > 0 && "flash")}>
        <div className="px-4 py-3 border-r border-border col-span-2 md:col-span-1"><div className="eyebrow">Verdict</div><div className="mt-1.5"><Verdict v={r.verdict} size="lg" /></div>{preview && <div className="text-[10px] font-mono text-warn mt-1">PREVIEW · UNSAVED</div>}</div>
        <Stat label="Levered IRR" value={pct(m.leveredIrrPct)} tone="gain" sub={`Unlev ${pct(m.unleveredIrrPct)}`} testid="text-irr" />
        <Stat label="Equity multiple" value={mult(m.equityMultiple)} sub={`Avg CoC ${pct(m.avgCocPct)}`} />
        <Stat label="Yield-on-cost" value={pct(m.stabilizedYocPct, 2)} sub={`Exit cap ${pct(m.exitCapPct, 2)}`} />
        <Stat label="Dev spread" value={bps(m.devSpreadBps)} tone={m.devSpreadBps < 100 ? "signal" : undefined} />
        <Stat label="Y1 DSCR" value={m.year1Dscr.toFixed(2)} sub={`DY ${pct(m.year1DebtYieldPct, 2)}`} tone={m.year1Dscr < 1.25 ? "signal" : undefined} />
        <Stat label="Total basis" value={usd(m.totalDevelopmentCost)} sub={`${usd(m.costPerUnit)}/unit`} />
        <Stat label="Score" value={r.scores.total.toFixed(0)} sub={`Conf ${pct(r.modelConfidencePct, 0)}`} />
      </div>
      <p className="font-display text-xl italic mb-5 border-l-[3px] border-signal pl-4">{r.verdictLine}</p>

      <div className="grid lg:grid-cols-[290px_1fr] gap-5 items-start">
        <aside className="panel lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] flex flex-col">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between"><div><div className="eyebrow">Inputs</div><div className="font-display text-lg">Assumptions</div></div>{dirty && <span className="font-mono text-[10px] text-warn uppercase">Edited</span>}</div>
          <div className="overflow-y-auto flex-1 px-4 py-2">
            {GROUPS.map(([g, fs]) => (
              <div key={g} className="py-2 border-b border-dashed border-border last:border-0"><div className="eyebrow mb-1.5">{g}</div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">{fs.map(([k, l]) => (
                  <label key={k} className="block"><span className="text-[10px] text-muted-foreground">{l}</span>
                    <input data-testid={`input-assumption-${k}`} type="number" step="any" value={a[k]} onChange={(e) => setA({ ...a, [k]: Number(e.target.value) })}
                      className={cn("field num !py-1 !text-[12px]", a[k] !== deal.assumptions[k] && "!border-warn bg-warn/5")} /></label>))}</div></div>))}
          </div>
          <div className="p-3 border-t border-border grid grid-cols-3 gap-1.5 bg-muted/40">
            <Btn variant="ghost" disabled={!dirty} onClick={() => { setA(deal.assumptions); setPreview(null); }} data-testid="button-reset"><RotateCcw className="h-3.5 w-3.5" /></Btn>
            <Btn variant="line" disabled={run.isPending} onClick={runPreview} data-testid="button-run-scenario"><FlaskConical className="h-3.5 w-3.5" />{run.isPending ? "…" : "Test"}</Btn>
            <Btn variant="signal" disabled={!dirty || update.isPending} onClick={() => patch({ assumptions: a }, "Saved · re-underwritten")} data-testid="button-save-assumptions"><Save className="h-3.5 w-3.5" />{update.isPending ? "…" : "Save"}</Btn>
          </div>
        </aside>

        <div className="min-w-0">
          <div className="flex gap-0 border-b border-border mb-5 overflow-x-auto">
            {TABS.map(([k, l]) => (
              <button key={k} data-testid={`tab-${k}`} onClick={() => setTab(k)} className={cn("relative px-3.5 py-2 text-[13px] whitespace-nowrap transition-colors", tab === k ? "text-foreground font-medium" : "text-muted-foreground hover:text-foreground")}>
                {l}<span className={cn("absolute left-0 right-0 -bottom-px h-[2px] bg-signal transition-transform origin-left", tab === k ? "scale-x-100" : "scale-x-0")} />
              </button>))}
          </div>
          <div key={tab} className="rise">
            {tab === "verdict" && <VerdictPanel r={r} />}
            {tab === "dcf" && <DcfPanel r={r} />}
            {tab === "waterfall" && <WaterfallPanel r={r} />}
            {tab === "scenarios" && <ScenarioPanel r={r} />}
            {tab === "docs" && <DocsPanel deal={deal} />}
            {tab === "comps" && <CompsPanel deal={deal} />}
            {tab === "checklist" && <ChecklistPanel deal={deal} />}
          </div>
        </div>
      </div>
      <ExportDialog dealId={id} open={exportOpen} onOpenChange={setExportOpen} />
    </>
  );
}
