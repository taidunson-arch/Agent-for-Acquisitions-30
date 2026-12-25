import {validationMessage} from "@/lib/validation";
import {MonthlyLedger} from "./monthly-plan";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useParseDealDocument, useDeleteDealDocument, useCreateChecklistItem, useUpdateChecklistItem, useAddDealComp, useDeleteDealComp,
  useExportIcMemo, getExportIcMemoQueryKey, getGetDealQueryKey, getListDealsQueryKey,
} from "@workspace/api-client-react";
import type { DealDetail, UnderwritingReport, SensitivityMatrix, DocumentParseInputDocType, ChecklistItemInputCategory, ChecklistItemStatus, DealCompInput } from "@workspace/api-client-react";
import { ResponsiveContainer, ComposedChart, Bar as RBar, Line, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { Check, Copy, Download, FileUp, Trash2, Plus, X, ShieldAlert, CircleDot } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Section, Btn, Empty, Sk, Bar } from "@/components/ui-kit";
import { usd, pct, bps, mult, num } from "@/lib/fmt";
import { cn } from "@/lib/utils";

/* ---------------- Verdict ---------------- */
export function VerdictPanel({ r }: { r: UnderwritingReport }) {
  const m = r.metrics;
  const s = r.scores;
  const offers = [["Opening", m.openingOffer], ["Target", m.targetOffer], ["Ceiling", m.ceilingOffer]] as const;
  const max = Math.max(m.ceilingOffer, m.supportedOffer, 1);
  return (
    <div className="grid xl:grid-cols-12 gap-5">
      <Section title="Buy box score" kicker={`${r.buyBoxName} · ${r.buyBoxVersion}`} className="xl:col-span-4">
        <div className="p-4">
          <div className="flex items-baseline gap-2"><span className="num text-5xl">{num(s.total)}</span><span className="text-muted-foreground num">/ 100</span></div>
          <div className="mt-4 space-y-3">
            {[["Levered IRR", s.irrScore], ["Dev spread", s.devSpreadScore], ["DSCR", s.dscrScore], ["Basis spread", s.basisSpreadScore]].map(([k, v]) => (
              <div key={k as string}><div className="flex justify-between text-[12px] mb-1"><span>{k}</span><span className="num">{num(v as number, 1)}</span></div><Bar value={v as number} max={25} tone="signal" /></div>))}
          </div>
          <div className="mt-4 pt-3 border-t border-dashed border-border grid grid-cols-2 gap-2 text-[12px]">
            <div><div className="eyebrow">Model confidence</div><div className="num text-lg">{pct(r.modelConfidencePct, 0)}</div></div>
            <div><div className="eyebrow">Rate freshness</div><div className="num text-lg">{bps(r.rateFreshnessBps)}</div><div className="text-[10px] text-muted-foreground">vs agency {pct(r.benchmarkAgencyRatePct, 2)}</div></div>
          </div>
        </div>
      </Section>
      <Section title="Offer strategy" kicker="Price ladder" className="xl:col-span-4">
        <div className="p-4 space-y-3">
          {!m.targetOffer ? <p className="text-signal">No bid · {r.bidAnalysis.reason || "Check asking price"}</p> : offers.map(([k, v]) => (
            <div key={k}><div className="flex justify-between items-baseline"><span className="eyebrow">{k}</span><span className="num text-lg">{usd(v)}</span></div><Bar value={v} max={max} tone={k === "Target" ? "signal" : "ink"} /></div>))}
          <div className="pt-3 border-t border-dashed border-border grid grid-cols-2 gap-3 text-[12px]">
            <div><div className="eyebrow">Supported value</div><div className="num">{m.supportedOffer ? usd(m.supportedOffer) : "No bid"}</div></div>
            <div><div className="eyebrow">Spread to ask</div><div className={cn("num", m.spreadDollars < 0 ? "text-signal" : "text-gain")}>{usd(m.spreadDollars)} · {pct(m.spreadPct)}</div></div>
            <div><div className="eyebrow">Residual land</div><div className="num">{usd(m.residualLandValue)}</div></div>
            <div><div className="eyebrow">Exit valuation</div><div className="num">{usd(m.exitValuation)}</div></div>
          </div>
        </div>
      </Section>
      <Section title="Advantage levers" kicker="Where the edge lives" className="xl:col-span-4">
        <div className="divide-y divide-dashed divide-border">
          {r.levers.length === 0 && <div className="p-4 text-sm text-muted-foreground">No levers identified.</div>}
          {r.levers.map((l, i) => (
            <div key={i} className="p-3 flex gap-3">
              <span className={cn("mt-1 h-2 w-2 shrink-0", l.kind === "upside" ? "bg-gain" : l.kind === "risk" ? "bg-signal" : "bg-warn")} />
              <div className="min-w-0"><div className="flex justify-between gap-2"><span className="text-[13px] font-medium">{l.title}</span><span className="num text-[11px] text-muted-foreground shrink-0">{l.impact}</span></div><p className="text-[12px] text-muted-foreground">{l.detail}</p></div>
            </div>))}
        </div>
      </Section>
      <Section title="Underwriting memo" kicker={`Ref ${r.refNo} · ${new Date(r.generatedAt).toLocaleString()}`} className="xl:col-span-12">
        <div className="p-5 md:columns-2 gap-10 font-display text-[17px] leading-relaxed">
          {r.narrative.map((p, i) => <p key={i} className={cn("mb-3 break-inside-avoid", i === 0 && "first-letter:text-5xl first-letter:float-left first-letter:mr-2 first-letter:leading-none first-letter:text-signal")}>{p}</p>)}
        </div>
      </Section>
    </div>
  );
}

/* ---------------- DCF & Debt ---------------- */
export function DcfPanel({ r }: { r: UnderwritingReport }) {
  const cf = r.cashFlows;
  const ds = r.debtSizing;
  const m = r.metrics;
  const rows: [string, (y: (typeof cf)[number]) => number, boolean?][] = [
    ["Potential gross income", (y) => y.pgi], ["Vacancy & concessions", (y) => -Math.abs(y.vacancyAndConcessions)], ["Ancillary income", (y) => y.ancillaryIncome],
    ["Effective gross income", (y) => y.egi, true], ["Operating expenses", (y) => -Math.abs(y.opex)], ["CapEx reserves", (y) => -Math.abs(y.capexReserves)],
    ["Net operating income", (y) => y.noi, true], ["Debt service", (y) => -Math.abs(y.debtService)], ["Cash flow before tax", (y) => y.cashFlowBeforeTax, true],
    ["Exit proceeds (net)", (y) => y.exitProceedsNet], ["Loan payoff", (y) => -Math.abs(y.loanPayoff)], ["Unlevered CF", (y) => y.totalUnleveredCf], ["Levered CF", (y) => y.totalLeveredCf, true],
  ];
  const cons = [["LTC", ds.ltcConstrainedLoan], ["LTV", ds.ltvConstrainedLoan], ["DSCR", ds.dscrConstrainedLoan], ["Debt Yield", ds.debtYieldConstrainedLoan]] as const;
  const maxLoan = Math.max(...cons.map((c) => c[1]), ds.requestedLoan, 1);
  const su = { sources: [["Senior loan", m.seniorLoan], ["Total equity", m.totalEquity]], uses: [["Acquisition / land", m.totalDevelopmentCost - m.hardCosts - m.softCosts - m.contingency - m.closingCosts], ["Hard costs", m.hardCosts], ["Soft costs", m.softCosts], ["Contingency", m.contingency], ["Closing costs", m.closingCosts]] } as const;
  return (
    <div className="grid xl:grid-cols-12 gap-5">
      {r.monthlyFlows && <div className="xl:col-span-12 panel min-w-0 p-4"><MonthlyLedger rows={r.monthlyFlows}/></div>}
      <Section title="Multi-year cash flow" kicker="Discounted cash flow · annual" className="xl:col-span-12">
        <div className="overflow-x-auto"><table className="dt w-full">
          <thead><tr><th className="!pl-4">Line item</th>{cf.map((y) => <th key={y.year}>Yr {y.year}</th>)}</tr></thead>
          <tbody>
            {rows.map(([l, g, b]) => (
              <tr key={l} className={b ? "[&>td]:font-semibold [&>td]:border-b-ink/30 [&>td]:border-solid" : ""}><td className="!pl-4 font-sans text-[12px]">{l}</td>
                {cf.map((y) => { const v = g(y); return <td key={y.year} className={v < 0 ? "text-signal" : ""}>{v < 0 ? `(${usd(-v)})` : usd(v)}</td>; })}</tr>))}
            <tr><td className="!pl-4 font-sans text-[12px]">DSCR</td>{cf.map((y) => <td key={y.year} className={y.dscr < 1.25 ? "text-signal" : ""}>{y.dscr.toFixed(2)}x</td>)}</tr>
            <tr><td className="!pl-4 font-sans text-[12px]">Debt yield</td>{cf.map((y) => <td key={y.year}>{pct(y.debtYieldPct, 2)}</td>)}</tr>
          </tbody></table></div>
        <div className="h-56 p-3">
          <ResponsiveContainer><ComposedChart data={cf.map((y) => ({ year: `Y${y.year}`, NOI: y.noi, "Levered CF": y.cashFlowBeforeTax, DSCR: y.dscr }))}>
            <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="2 4" vertical={false} />
            <XAxis dataKey="year" tick={{ fontSize: 10, fontFamily: "IBM Plex Mono" }} stroke="hsl(var(--muted-foreground))" />
            <YAxis yAxisId="l" tickFormatter={(v) => usd(v)} tick={{ fontSize: 10, fontFamily: "IBM Plex Mono" }} stroke="hsl(var(--muted-foreground))" width={64} />
            <YAxis yAxisId="r" orientation="right" tick={{ fontSize: 10, fontFamily: "IBM Plex Mono" }} stroke="hsl(var(--muted-foreground))" width={36} />
            <Tooltip contentStyle={{ fontFamily: "IBM Plex Mono", fontSize: 11, borderRadius: 2, background: "hsl(var(--card))" }} formatter={(v: number, n: string) => (n === "DSCR" ? `${v.toFixed(2)}x` : usd(v))} />
            <RBar yAxisId="l" dataKey="NOI" fill="hsl(var(--chart-2))" />
            <RBar yAxisId="l" dataKey="Levered CF" fill="hsl(var(--chart-1))" />
            <Line yAxisId="r" dataKey="DSCR" stroke="hsl(var(--chart-3))" strokeWidth={2} dot={{ r: 3 }} />
          </ComposedChart></ResponsiveContainer>
        </div>
      </Section>
      <Section title="Debt sizing" kicker={`Binding: ${ds.bindingConstraint}`} className="xl:col-span-7">
        <div className="p-4 space-y-3">
          {cons.map(([k, v]) => { const bind = Math.abs(v - ds.bindingLoanAmount) < 1; return (
            <div key={k} className="grid grid-cols-[90px_1fr_90px] items-center gap-3">
              <span className={cn("text-[12px]", bind && "text-signal font-semibold")}>{k}{bind && " ●"}</span><Bar value={v} max={maxLoan} tone={bind ? "signal" : "ink"} /><span className="num text-[12px] text-right">{usd(v)}</span>
            </div>); })}
          <div className="grid grid-cols-[90px_1fr_90px] items-center gap-3 text-muted-foreground"><span className="text-[12px]">Requested</span><Bar value={ds.requestedLoan} max={maxLoan} /><span className="num text-[12px] text-right">{usd(ds.requestedLoan)}</span></div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-3 border-t border-dashed border-border">
            {[["Loan", usd(ds.bindingLoanAmount)], ["Actual LTC", pct(ds.actualLtcPct)], ["Actual LTV", pct(ds.actualLtvPct)], ["Y1 / Stab DSCR", `${ds.year1Dscr.toFixed(2)} / ${ds.stabilizedDscr.toFixed(2)}`], ["Y1 debt yield", pct(ds.year1DebtYieldPct, 2)], ["Stab debt yield", pct(ds.stabilizedDebtYieldPct, 2)], ["IO debt service", usd(ds.ioAnnualDebtService)], ["Amort debt service", usd(ds.amortAnnualDebtService)]].map(([k, v]) => (
              <div key={k}><div className="eyebrow">{k}</div><div className="num text-sm">{v}</div></div>))}
          </div>
        </div>
      </Section>
      <Section title="Sources & uses" kicker={`Total ${usd(m.totalDevelopmentCost)}`} className="xl:col-span-5">
        <div className="grid grid-cols-2 divide-x divide-border">
          {(["sources", "uses"] as const).map((side) => (
            <div key={side} className="p-4"><div className="eyebrow mb-2">{side}</div>
              {su[side].map(([k, v]) => (<div key={k} className="flex justify-between text-[12px] py-1 border-b border-dashed border-border"><span>{k}</span><span className="num">{usd(v)}</span></div>))}
              <div className="flex justify-between text-[12px] pt-1.5 font-semibold"><span>Total</span><span className="num">{usd(su[side].reduce((a, [, v]) => a + v, 0))}</span></div>
            </div>))}
        </div>
        <div className="grid grid-cols-3 border-t border-border">
          {[["$/unit", usd(m.costPerUnit, false)], ["$/SF", usd(m.costPerSqft, false)], ["Going-in cap", pct(m.goingInCapPct, 2)]].map(([k, v]) => <div key={k} className="p-3 border-r last:border-r-0 border-border"><div className="eyebrow">{k}</div><div className="num text-sm">{v}</div></div>)}
        </div>
      </Section>
    </div>
  );
}

/* ---------------- Waterfall ---------------- */
export function WaterfallPanel({ r }: { r: UnderwritingReport }) {
  const w = r.waterfall;
  const money = (v: number) => <span className={v < 0 ? "text-signal" : ""}>{v < 0 ? `(${usd(-v, false)})` : v === 0 ? "-" : usd(v, false)}</span>;
  return (
    <div className="grid xl:grid-cols-12 gap-5">
      <Section title="LP / GP outcomes" kicker="Promote waterfall" className="xl:col-span-5">
        <div className="grid grid-cols-2 divide-x divide-border">
          {[["Limited partner", w.lpIrrPct, w.lpEquityMultiple, w.lpEquity, w.lpDistributions], ["General partner", w.gpIrrPct, w.gpEquityMultiple, w.gpEquity, w.gpDistributions]].map(([k, irr, em, eq, dist]) => (
            <div key={k as string} className="p-4"><div className="eyebrow">{k}</div><div className="num text-3xl mt-1 text-gain">{pct(irr as number)}</div><div className="num text-sm">{mult(em as number)}</div>
              <div className="mt-3 text-[12px] space-y-1"><div className="flex justify-between"><span className="text-muted-foreground">Equity</span><span className="num">{usd(eq as number)}</span></div><div className="flex justify-between"><span className="text-muted-foreground">Distributions</span><span className="num">{usd(dist as number)}</span></div></div></div>))}
        </div>
        <div className="p-4 border-t-2 border-ink flex justify-between items-baseline"><span className="eyebrow">GP promote earned</span><span className="num text-2xl text-signal">{usd(w.gpPromoteDollars)}</span></div>
        <div className="px-4 pb-4 text-[12px] text-muted-foreground">{w.partnership?"Common equity":"Total equity"} {usd(w.totalEquity)} · distributions {usd(w.totalDistributions)}</div>
      </Section>
      <Section title="Tier splits" kicker="Distribution by hurdle" className="xl:col-span-7">
        <div className="overflow-x-auto"><table className="dt w-full"><thead><tr><th className="!pl-4">Tier</th><th>LP %</th><th>GP %</th><th>LP $</th><th>GP $</th><th>Total</th></tr></thead>
          <tbody>{w.tiers.map((t) => <tr key={t.name}><td className="!pl-4 font-sans text-[12px]">{t.name}</td><td>{pct(t.lpSharePct, 0)}</td><td>{pct(t.gpSharePct, 0)}</td><td>{usd(t.lpDollars)}</td><td className="text-signal">{usd(t.gpDollars)}</td><td className="font-semibold">{usd(t.totalDollars)}</td></tr>)}</tbody></table></div>
        <div className="p-4 space-y-2">{w.tiers.map((t) => (
          <div key={t.name} className="flex h-3 overflow-hidden"><div className="bg-ink transition-all" style={{ width: `${t.lpSharePct}%` }} /><div className="bg-signal transition-all" style={{ width: `${t.gpSharePct}%` }} /></div>))}
          <div className="flex gap-4 text-[10px] font-mono uppercase text-muted-foreground pt-1"><span className="flex items-center gap-1"><span className="h-2 w-2 bg-ink" />LP</span><span className="flex items-center gap-1"><span className="h-2 w-2 bg-signal" />GP</span></div>
        </div>
      </Section>
      <Section title={w.partnership?"Common partner cash flows · excludes preferred and fees":"Partner cash flows"} kicker={r.monthlyFlows?"Annual totals · IRRs from monthly flows":"By year · basis for partner IRRs"} className="xl:col-span-12">
        <div className="overflow-x-auto"><table className="dt w-full"><thead><tr><th className="!pl-4">Year</th><th>LP</th><th>GP</th><th>Total</th></tr></thead>
          <tbody>
            {w.partnerCashFlows.map((f) => <tr key={f.year}><td className="!pl-4">{f.year}</td><td>{money(f.lp)}</td><td>{money(f.gp)}</td><td className="font-semibold">{money(f.lp + f.gp)}</td></tr>)}
            <tr className="[&>td]:font-semibold"><td className="!pl-4 font-sans text-[12px]">IRR</td><td>{pct(w.lpIrrPct, 2)}</td><td>{pct(w.gpIrrPct, 2)}</td><td /></tr>
          </tbody></table></div>
      </Section>
    </div>
  );
}

/* ---------------- Scenarios & sensitivity ---------------- */
function Matrix({ m, fmtRow, fmtCol }: { m: SensitivityMatrix; fmtRow: (n: number) => string; fmtCol: (n: number) => string }) {
  const all = m.cells.flat().map((c) => c.leveredIrrPct);
  const lo = Math.min(...all), hi = Math.max(...all);
  return (
    <Section title={m.title} kicker={`${m.rowLabel} ↓ · ${m.colLabel} →`}>
      <div className="overflow-x-auto p-3"><table className="w-full border-collapse">
        <thead><tr><th />{m.colValues.map((c) => <th key={c} className="eyebrow p-1.5 text-center">{fmtCol(c)}</th>)}</tr></thead>
        <tbody>{m.cells.map((row, i) => (
          <tr key={i}><th className="eyebrow p-1.5 text-right pr-3">{fmtRow(m.rowValues[i])}</th>
            {row.map((c, j) => { const t = (c.leveredIrrPct - lo) / (hi - lo || 1); return (
              <td key={j} title={`EMx ${mult(c.equityMultiple)} · spread ${bps(c.devSpreadBps)} · DSCR ${c.dscr.toFixed(2)}`} className="p-0">
                <div className="num text-[11px] text-center py-2 m-[1px] transition-transform hover:scale-110 hover:relative hover:z-10 cursor-default" style={{ background: t > 0.5 ? `hsl(164 52% 30% / ${(t - 0.5) * 1.4})` : `hsl(11 86% 52% / ${(0.5 - t) * 1.4})`, color: Math.abs(t - 0.5) > 0.35 ? "hsl(42 40% 97%)" : undefined }}>{pct(c.leveredIrrPct)}</div>
              </td>); })}
          </tr>))}</tbody></table></div>
    </Section>
  );
}

export function ScenarioPanel({ r }: { r: UnderwritingReport }) {
  return (
    <div className="space-y-5">
      <div className="grid md:grid-cols-3 gap-4">
        {r.scenarios.map((s, i) => (
          <div key={s.name} className="panel rise overflow-hidden" style={{ animationDelay: `${i * 60}ms` }}>
            <div className={cn("h-1", i === 0 ? "bg-signal" : i === 1 ? "bg-ink" : "bg-gain")} />
            <div className="p-4"><div className="eyebrow">Scenario</div><div className="font-display text-2xl">{s.name}</div>
              <div className="num text-3xl mt-2">{pct(s.leveredIrrPct)}</div><div className="text-[11px] text-muted-foreground">levered IRR · {mult(s.equityMultiple)}</div>
              <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-dashed border-border text-[12px]">
                {[["Rent growth", pct(s.rentGrowthPct)], ["Exit cap", pct(s.exitCapPct, 2)], ["Hard cost Δ", pct(s.hardCostDeltaPct)], ["YoC", pct(s.stabilizedYocPct, 2)], ["Spread", bps(s.devSpreadBps)], ["DSCR", s.dscr.toFixed(2)]].map(([k, v]) => <div key={k}><div className="eyebrow">{k}</div><div className="num">{v}</div></div>)}
              </div></div>
          </div>))}
      </div>
      <div className="grid xl:grid-cols-2 gap-5">
        <Matrix m={r.sensitivityExitVsRent} fmtRow={(n) => pct(n, 2)} fmtCol={(n) => pct(n, 1)} />
        <Matrix m={r.sensitivityCapexVsExit} fmtRow={(n) => pct(n, 0)} fmtCol={(n) => pct(n, 2)} />
      </div>
    </div>
  );
}

/* ---------------- Documents & verification ---------------- */
const SEV: Record<string, string> = { pass: "text-gain", warning: "text-warn", critical: "text-signal", missing: "text-muted-foreground" };
export function DocsPanel({ deal,locked,onApplied }: { deal: DealDetail;locked:boolean;onApplied:(d:DealDetail)=>void }) {
  const r = deal.report;
  const qc = useQueryClient();
  const { toast } = useToast();
  const parse = useParseDealDocument();
  const delDoc = useDeleteDealDocument();
  const [docType, setDocType] = useState<DocumentParseInputDocType>("om");
  const [fileName, setFileName] = useState("");
  const [raw, setRaw] = useState("");
  const [apply, setApply] = useState(false);
  const manual = locked || !!deal.assumptions.operatingPlan?.enabled;
  const inv = () => { qc.invalidateQueries({ queryKey: getGetDealQueryKey(deal.id) }); qc.invalidateQueries({ queryKey: getListDealsQueryKey() }); };
  const onFile = async (f?: File) => { if (!f) return; setFileName(f.name); setRaw(await f.text()); };
  const submit = () => parse.mutate({ id: deal.id, data: { docType, fileName: fileName || `${docType}-paste.txt`, rawContent: raw, applyToAssumptions: apply && !manual } }, {
    onSuccess: (d, variables) => { if (variables.data.applyToAssumptions) onApplied(d); inv(); setRaw(""); setFileName(""); toast({ title: "Document ingested", description: `${d.documents.length} documents on file · ${d.report.verdict}` }); },
    onError: e => toast({ title: "Parse failed", description: validationMessage(e), variant: "destructive" }),
  });
  return (
    <div className="grid xl:grid-cols-12 gap-5">
      <Section title="AI document ingestion" kicker="OM · Rent roll · T-12" className="xl:col-span-5">
        <div className="p-4 space-y-3">
          <div className="flex gap-1">{(["om", "rent_roll", "t12"] as const).map((t) => (
            <button key={t} data-testid={`toggle-doctype-${t}`} onClick={() => setDocType(t)} className={cn("flex-1 py-1.5 text-[11px] font-mono uppercase border rounded-sm transition-colors", docType === t ? "bg-ink text-background border-ink" : "border-border bg-card")}>{t === "om" ? "OM" : t === "t12" ? "T-12" : "Rent Roll"}</button>))}</div>
          <label className="flex items-center gap-2 border border-dashed border-ink/30 p-3 cursor-pointer hover:border-signal hover:bg-signal/5 transition-colors rounded-sm">
            <FileUp className="h-4 w-4 text-signal" /><span className="text-[12px]">{fileName || "Upload .txt or .csv"}</span>
            <input data-testid="input-file" type="file" accept=".txt,.csv,.md,.tsv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
          <input data-testid="input-filename" className="field" placeholder="File name" value={fileName} onChange={(e) => setFileName(e.target.value)} />
          <textarea data-testid="input-raw" className="field num !text-[11px] h-40 resize-y" placeholder="Or paste raw text / CSV here…" value={raw} onChange={(e) => setRaw(e.target.value)} />
          <label className="flex items-center gap-2 text-[12px]"><input type="checkbox" data-testid="checkbox-apply" checked={apply && !manual} disabled={manual} onChange={(e) => setApply(e.target.checked)} className="accent-[hsl(var(--signal))]" />{manual?"Review manually · monthly plan or unsaved changes":"Apply extracted values to assumptions and re-underwrite"}</label>
          <Btn variant="signal" className="w-full" disabled={raw.length < 10 || parse.isPending} onClick={submit} data-testid="button-parse">{parse.isPending ? "Extracting…" : "Ingest document"}</Btn>
        </div>
      </Section>
      <Section title="Document register" kicker={`${deal.documents.length} on file`} className="xl:col-span-7">
        {deal.documents.length === 0 ? <Empty title="No documents ingested" body="Feed the OM, rent roll, and T-12 to unlock cross-document reconciliation." /> : (
          <div className="divide-y divide-border">{deal.documents.map((d) => (
            <div key={d.id} className="p-3 rise" data-testid={`row-doc-${d.id}`}>
              <div className="flex items-start justify-between gap-2"><div><span className="font-mono text-[10px] uppercase bg-ink text-background px-1.5 py-0.5 mr-2">{d.docType.replace("_", " ")}</span><span className="text-[13px] font-medium">{d.fileName}</span>
                <div className="text-[10px] text-muted-foreground font-mono mt-0.5">{new Date(d.uploadedAt).toLocaleString()} · {d.parsedByAi ? "AI parsed" : "Rules parsed"}</div></div>
                <button data-testid={`button-delete-doc-${d.id}`} disabled={delDoc.isPending} onClick={() => delDoc.mutate({ id: deal.id, docId: d.id }, { onSuccess: () => { inv(); toast({ title: "Document removed" }); } })} className="p-1 text-muted-foreground hover:text-signal"><Trash2 className="h-3.5 w-3.5" /></button></div>
              <p className="text-[12px] text-muted-foreground mt-1.5">{d.summary}</p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1.5 num text-[11px]">
                {d.extractedUnits != null && <span>Units {d.extractedUnits}</span>}{d.extractedAskingPrice != null && <span>Ask {usd(d.extractedAskingPrice)}</span>}{d.extractedInPlaceRent != null && <span>In-place {usd(d.extractedInPlaceRent, false)}</span>}
                {d.extractedMarketRent != null && <span>Market {usd(d.extractedMarketRent, false)}</span>}{d.extractedTrailingNoi != null && <span>T-NOI {usd(d.extractedTrailingNoi)}</span>}{d.extractedOpexRatioPct != null && <span>OpEx {pct(d.extractedOpexRatioPct)}</span>}{d.extractedVacancyPct != null && <span>Vac {pct(d.extractedVacancyPct)}</span>}
              </div>
              {d.redFlags.length > 0 && <ul className="mt-2 space-y-0.5">{d.redFlags.map((f, i) => <li key={i} className="flex gap-1.5 text-[12px] text-signal"><ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" />{f}</li>)}</ul>}
            </div>))}</div>)}
      </Section>
      <Section title="Cross-document reconciliation" kicker="OM vs rent roll vs T-12" className="xl:col-span-12">
        <div className="overflow-x-auto"><table className="dt w-full"><thead><tr><th className="!pl-4">Field</th><th>OM</th><th>Rent roll</th><th>T-12</th><th>Variance</th><th>Severity</th><th className="!text-left">Note</th></tr></thead>
          <tbody>{r.reconciliation.map((c) => <tr key={c.field}><td className="!pl-4 font-sans text-[12px]">{c.field}</td><td>{c.omValue ?? "—"}</td><td>{c.rentRollValue ?? "—"}</td><td>{c.t12Value ?? "—"}</td><td>{c.variancePct == null ? "—" : pct(c.variancePct)}</td>
            <td className={cn("uppercase text-[10px] font-semibold", SEV[c.severity])}>{c.severity}</td><td className="!text-left font-sans text-[12px] text-muted-foreground whitespace-normal min-w-[220px]">{c.note}</td></tr>)}</tbody></table></div>
      </Section>
      <Section title="Computational audit" kicker="Cash flow reconciliation" className="xl:col-span-6">
        <table className="dt w-full"><thead><tr><th className="!pl-4">Metric</th><th>Reported</th><th>Recomputed</th><th>Δ bps</th><th></th></tr></thead>
          <tbody>{r.computationAudit.map((a) => <tr key={a.metric}><td className="!pl-4 font-sans text-[12px]">{a.metric}</td><td>{num(a.reportedValue, 2)}</td><td>{num(a.recomputedValue, 2)}</td><td>{num(a.varianceBps, 1)}</td><td>{a.passed ? <Check className="h-3.5 w-3.5 text-gain inline" /> : <X className="h-3.5 w-3.5 text-signal inline" />}</td></tr>)}</tbody></table>
        <div className="border-t border-border divide-y divide-dashed divide-border">{r.verificationItems.map((v) => (
          <div key={v.item} className="px-4 py-2 flex gap-3 text-[12px]"><CircleDot className={cn("h-3.5 w-3.5 mt-0.5 shrink-0", v.status === "verified" ? "text-gain" : v.status === "flagged" ? "text-signal" : "text-muted-foreground")} />
            <div><span className="font-medium">{v.item}</span> <span className="text-muted-foreground font-mono text-[10px] uppercase">· {v.status.replace("_", " ")} · {v.source}</span><div className="text-muted-foreground">{v.note}</div></div></div>))}</div>
      </Section>
      <Section title="Portfolio concentration" kicker="Limits vs current book" className="xl:col-span-6">
        <div className="divide-y divide-dashed divide-border">{r.portfolioChecks.map((p, i) => (
          <div key={i} className="p-4"><div className="flex justify-between items-baseline"><span className="text-[13px] font-medium">{p.dimension}: {p.label}</span><span className={cn("font-mono text-[10px] uppercase", p.withinLimit ? "text-gain" : "text-signal")}>{p.withinLimit ? "Within limit" : p.currentCount > p.limitCount ? "Policy breach" : "Exposure warning"}</span></div>
            <div className="my-2"><Bar value={p.currentCount} max={p.limitCount} tone={p.withinLimit ? "ink" : "signal"} /></div>
            <div className="flex justify-between num text-[11px] text-muted-foreground"><span>{p.currentCount} / {p.limitCount} deals</span><span>{usd(p.currentExposureDollars)} · cap {pct(p.limitExposurePct, 0)}</span></div>
            <p className="text-[12px] text-muted-foreground mt-1">{p.note}</p></div>))}</div>
      </Section>
    </div>
  );
}

/* ---------------- Comps ---------------- */
const BLANK_COMP: DealCompInput = { address: "", distanceMi: 1.2, units: 96, yearBuilt: 2004, pricePerUnit: 178500, capRatePct: 5.4, avgRent: 1580, saleDate: new Date().toISOString().slice(0, 10), source: "CoStar" };
export function CompsPanel({ deal }: { deal: DealDetail }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const add = useAddDealComp();
  const del = useDeleteDealComp();
  const [c, setC] = useState<DealCompInput>(BLANK_COMP);
  const inv = () => qc.invalidateQueries({ queryKey: getGetDealQueryKey(deal.id) });
  const fields: [keyof DealCompInput, string, string][] = [["distanceMi", "Dist (mi)", "number"], ["units", "Units", "number"], ["yearBuilt", "Built", "number"], ["pricePerUnit", "$/unit", "number"], ["capRatePct", "Cap %", "number"], ["avgRent", "Avg rent", "number"], ["saleDate", "Sale date", "date"], ["source", "Source", "text"]];
  const avg = (k: "pricePerUnit" | "capRatePct" | "avgRent") => deal.comps.length ? deal.comps.reduce((a, x) => a + x[k], 0) / deal.comps.length : 0;
  return (
    <div className="space-y-5">
      <Section title="Verified sale comps" kicker={`${deal.comps.length} comps · avg ${usd(avg("pricePerUnit"), false)}/unit · ${pct(avg("capRatePct"), 2)} cap · ${usd(avg("avgRent"), false)} rent`}>
        {deal.comps.length === 0 ? <Empty title="No comps yet" body="Add trades below to anchor basis and exit cap assumptions." /> : (
          <div className="overflow-x-auto"><table className="dt w-full"><thead><tr><th className="!pl-4">Address</th><th>Dist</th><th>Units</th><th>Built</th><th>$/unit</th><th>Cap</th><th>Rent</th><th>Sold</th><th>Source</th><th></th></tr></thead>
            <tbody>{deal.comps.map((x) => <tr key={x.id} className="rise"><td className="!pl-4 font-sans text-[12px]">{x.address}</td><td>{x.distanceMi.toFixed(1)} mi</td><td>{x.units}</td><td>{x.yearBuilt}</td><td>{usd(x.pricePerUnit, false)}</td><td>{pct(x.capRatePct, 2)}</td><td>{usd(x.avgRent, false)}</td><td>{x.saleDate}</td><td>{x.source}</td>
              <td><button data-testid={`button-delete-comp-${x.id}`} onClick={() => del.mutate({ id: deal.id, compId: x.id }, { onSuccess: () => { inv(); toast({ title: "Comp removed" }); } })} className="p-1 text-muted-foreground hover:text-signal"><Trash2 className="h-3.5 w-3.5" /></button></td></tr>)}</tbody></table></div>)}
      </Section>
      <Section title="Add comp" kicker="Manual entry">
        <div className="p-4 grid grid-cols-2 md:grid-cols-5 lg:grid-cols-9 gap-2 items-end">
          <label className="col-span-2"><span className="eyebrow">Address</span><input data-testid="input-comp-address" className="field mt-1" value={c.address} onChange={(e) => setC({ ...c, address: e.target.value })} /></label>
          {fields.map(([k, l, t]) => <label key={k}><span className="eyebrow">{l}</span><input data-testid={`input-comp-${k}`} type={t} step="any" className="field mt-1 num" value={c[k] as string | number} onChange={(e) => setC({ ...c, [k]: t === "number" ? Number(e.target.value) : e.target.value })} /></label>)}
          <Btn variant="ink" className="col-span-2 md:col-span-1 h-[34px]" disabled={!c.address || add.isPending} data-testid="button-add-comp"
            onClick={() => add.mutate({ id: deal.id, data: c }, { onSuccess: () => { inv(); setC(BLANK_COMP); toast({ title: "Comp added" }); }, onError: () => toast({ title: "Could not add comp", variant: "destructive" }) })}><Plus className="h-3.5 w-3.5" />Add</Btn>
        </div>
      </Section>
    </div>
  );
}

/* ---------------- Checklist ---------------- */
const CATS = ["financial", "physical", "legal", "environmental", "market", "debt"] as const;
const STATUSES: ChecklistItemStatus[] = ["open", "in_progress", "cleared", "flagged"];
const ST_CLS: Record<string, string> = { open: "border-border", in_progress: "border-warn text-warn", cleared: "border-gain bg-gain text-white", flagged: "border-signal bg-signal text-white" };
export function ChecklistPanel({ deal }: { deal: DealDetail }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const create = useCreateChecklistItem();
  const update = useUpdateChecklistItem();
  const [title, setTitle] = useState("");
  const [cat, setCat] = useState<ChecklistItemInputCategory>("financial");
  const [owner, setOwner] = useState("");
  const [due, setDue] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const inv = () => { qc.invalidateQueries({ queryKey: getGetDealQueryKey(deal.id) }); qc.invalidateQueries({ queryKey: getListDealsQueryKey() }); };
  const cleared = deal.checklist.filter((c) => c.status === "cleared").length;
  const cycle = (id: string, s: ChecklistItemStatus) => {
    const next = STATUSES[(STATUSES.indexOf(s) + 1) % STATUSES.length];
    update.mutate({ id: deal.id, itemId: id, data: { status: next } }, { onSuccess: () => { inv(); toast({ title: `Marked ${next.replace("_", " ")}` }); } });
  };
  return (
    <div className="space-y-5">
      <div className="panel p-4 flex items-center gap-4"><div className="eyebrow shrink-0">Diligence progress</div><div className="flex-1"><Bar value={cleared} max={deal.checklist.length || 1} tone="gain" /></div><span className="num text-sm">{cleared} / {deal.checklist.length}</span></div>
      <div className="grid lg:grid-cols-2 gap-5">
        {CATS.map((k) => { const items = deal.checklist.filter((c) => c.category === k); return (
          <Section key={k} title={k[0].toUpperCase() + k.slice(1)} kicker={`${items.filter((i) => i.status === "cleared").length}/${items.length} cleared`}>
            {items.length === 0 ? <div className="p-4 text-[12px] text-muted-foreground">No items in this workstream.</div> : (
              <div className="divide-y divide-dashed divide-border">{items.map((it) => (
                <div key={it.id} className="p-3 flex gap-3" data-testid={`row-check-${it.id}`}>
                  <button data-testid={`button-status-${it.id}`} onClick={() => cycle(it.id, it.status)} title="Cycle status" className={cn("h-5 w-5 shrink-0 border-2 rounded-sm flex items-center justify-center transition-all active:scale-75", ST_CLS[it.status])}>
                    {it.status === "cleared" && <Check className="h-3 w-3" />}{it.status === "flagged" && <span className="text-[10px] font-bold">!</span>}{it.status === "in_progress" && <span className="h-1.5 w-1.5 bg-current rounded-full" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between gap-2"><span className={cn("text-[13px]", it.status === "cleared" && "line-through text-muted-foreground")}>{it.title}</span><span className="font-mono text-[10px] uppercase text-muted-foreground shrink-0">{it.status.replace("_", " ")}</span></div>
                    <div className="text-[10px] font-mono text-muted-foreground">{it.owner || "Unassigned"}{it.dueDate ? ` · due ${it.dueDate}` : ""}</div>
                    <input data-testid={`input-note-${it.id}`} className="w-full bg-transparent text-[12px] mt-1 border-b border-transparent focus:border-signal outline-none placeholder:text-muted-foreground/60" placeholder="Add note…"
                      value={notes[it.id] ?? it.notes ?? ""} onChange={(e) => setNotes({ ...notes, [it.id]: e.target.value })}
                      onBlur={(e) => { if (e.target.value !== (it.notes ?? "")) update.mutate({ id: deal.id, itemId: it.id, data: { notes: e.target.value || null } }, { onSuccess: () => { inv(); toast({ title: "Note saved" }); } }); }} />
                  </div>
                </div>))}</div>)}
          </Section>); })}
      </div>
      <Section title="Add diligence item" kicker="New request">
        <div className="p-4 grid grid-cols-2 md:grid-cols-[1fr_140px_140px_150px_auto] gap-2 items-end">
          <label className="col-span-2 md:col-span-1"><span className="eyebrow">Item</span><input data-testid="input-check-title" className="field mt-1" placeholder="Phase I ESA review" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label><span className="eyebrow">Workstream</span><select data-testid="select-check-category" className="field mt-1" value={cat} onChange={(e) => setCat(e.target.value as ChecklistItemInputCategory)}>{CATS.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
          <label><span className="eyebrow">Owner</span><input data-testid="input-check-owner" className="field mt-1" value={owner} onChange={(e) => setOwner(e.target.value)} /></label>
          <label><span className="eyebrow">Due</span><input data-testid="input-check-due" type="date" className="field mt-1" value={due} onChange={(e) => setDue(e.target.value)} /></label>
          <Btn variant="ink" className="h-[34px]" disabled={!title || create.isPending} data-testid="button-add-check"
            onClick={() => create.mutate({ id: deal.id, data: { title, category: cat, owner: owner || undefined, dueDate: due || null } }, { onSuccess: () => { inv(); setTitle(""); toast({ title: "Item added" }); } })}><Plus className="h-3.5 w-3.5" />Add</Btn>
        </div>
      </Section>
    </div>
  );
}

/* ---------------- Export ---------------- */
export function ExportDialog({ dealId, open, onOpenChange }: { dealId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { data: result, isFetching: isLoading, isError, refetch } = useExportIcMemo(dealId, { query: { enabled: open, staleTime: 0, queryKey: getExportIcMemoQueryKey(dealId) } });
  const data = isLoading || isError ? undefined : result;
  const [tab, setTab] = useState<"ic" | "loi">("ic");
  const [copied, setCopied] = useState(false);
  const text = data ? (tab === "ic" ? data.icMemoMarkdown : data.loiDraftMarkdown) : "";
  const copy = async () => { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); };
  const download = () => { const b = new Blob([text], { type: "text/markdown" }); const u = URL.createObjectURL(b); const a = document.createElement("a"); a.href = u; a.download = `${data?.refNo ?? "memo"}-${tab === "ic" ? "IC-Memo" : "LOI"}.md`; a.click(); URL.revokeObjectURL(u); };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl p-0 gap-0 rounded-sm max-h-[90dvh] flex flex-col">
        <div className="px-6 pt-6 pb-3 border-b-2 border-ink">
          <div className="eyebrow">{data ? `Ref ${data.refNo} · ${new Date(data.generatedAt).toLocaleString()}` : "Generating"}</div>
          <DialogTitle className="font-display text-3xl font-normal">{data?.dealName ?? "Committee package"}</DialogTitle>
          <DialogDescription className="sr-only">IC memo and LOI draft export</DialogDescription>
          <div className="flex items-center justify-between mt-3 gap-2 flex-wrap">
            <div className="flex gap-1">{(["ic", "loi"] as const).map((t) => <button key={t} data-testid={`tab-export-${t}`} onClick={() => setTab(t)} className={cn("px-3 py-1 text-[11px] font-mono uppercase border rounded-sm", tab === t ? "bg-ink text-background border-ink" : "border-border")}>{t === "ic" ? "IC Memo" : "LOI Draft"}</button>)}</div>
            <div className="flex gap-2"><Btn variant="line" onClick={copy} disabled={!data} data-testid="button-copy-memo">{copied ? <Check className="h-3.5 w-3.5 text-gain" /> : <Copy className="h-3.5 w-3.5" />}{copied ? "Copied" : "Copy"}</Btn><Btn variant="ink" onClick={download} disabled={!data} data-testid="button-download-memo"><Download className="h-3.5 w-3.5" />Download .md</Btn></div>
          </div>
        </div>
        <div className="overflow-y-auto p-6 bg-card">
          {isLoading ? <div className="space-y-2">{Array.from({ length: 10 }).map((_, i) => <Sk key={i} className="h-4" />)}</div> : isError ? <div className="text-sm">Export failed. <button className="text-signal underline" onClick={() => refetch()}>Retry</button></div> :
            <pre className="whitespace-pre-wrap font-mono text-[12px] leading-relaxed">{text}</pre>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
