import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { useCompareDeals, useListDeals } from "@workspace/api-client-react";
import type { DealDetail } from "@workspace/api-client-react";
import { Crown } from "lucide-react";
import { PageHead } from "@/components/shell";
import { Btn, Empty, ErrorState, Sk, Verdict } from "@/components/ui-kit";
import { usd, pct, bps, mult, num } from "@/lib/fmt";
import { cn } from "@/lib/utils";

type Row = { label: string; get: (d: DealDetail) => number; fmt: (n: number) => string; higher: boolean };
const ROWS: Row[] = [
  { label: "Levered IRR", get: (d) => d.report.metrics.leveredIrrPct, fmt: (n) => pct(n), higher: true },
  { label: "Equity multiple", get: (d) => d.report.metrics.equityMultiple, fmt: mult, higher: true },
  { label: "Yield-on-cost", get: (d) => d.report.metrics.stabilizedYocPct, fmt: (n) => pct(n, 2), higher: true },
  { label: "Development spread", get: (d) => d.report.metrics.devSpreadBps, fmt: bps, higher: true },
  { label: "Year-1 DSCR", get: (d) => d.report.metrics.year1Dscr, fmt: (n) => n.toFixed(2), higher: true },
  { label: "Basis / unit", get: (d) => d.report.metrics.costPerUnit, fmt: (n) => usd(n, false), higher: false },
  { label: "Total basis", get: (d) => d.report.metrics.totalDevelopmentCost, fmt: (n) => usd(n), higher: false },
  { label: "Buy box score", get: (d) => d.report.scores.total, fmt: (n) => num(n), higher: true },
];

export default function Compare() {
  const initial = new URLSearchParams(window.location.search).get("ids")?.split(",").filter(Boolean) ?? [];
  const [ids, setIds] = useState<string[]>(initial);
  const { data: deals } = useListDeals();
  const cmp = useCompareDeals();
  const mutRef = useRef(cmp.mutate);
  mutRef.current = cmp.mutate;
  const key = ids.join(",");
  useEffect(() => { if (ids.length >= 2) mutRef.current({ data: { dealIds: ids } }); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (id: string) => setIds((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= 5 ? s : [...s, id]));
  const res = ids.length >= 2 ? cmp.data : undefined;

  return (
    <>
      <PageHead kicker="Side-by-side · 2 to 5 deals" title="Comparison" />
      <div className="flex flex-wrap gap-1.5 mb-5">
        {deals?.map((d) => (
          <button key={d.id} data-testid={`toggle-compare-${d.id}`} onClick={() => toggle(d.id)}
            className={cn("px-2.5 py-1 text-xs border rounded-sm transition-all", ids.includes(d.id) ? "bg-ink text-background border-ink" : "bg-card border-border hover:border-ink/50")}>{d.dealName}</button>))}
      </div>
      {ids.length < 2 ? <div className="panel"><Empty title="Select at least two deals" body="Pick from the chips above, or multi-select from the pipeline." /></div> :
        cmp.isError ? <ErrorState onRetry={() => cmp.mutate({ data: { dealIds: ids } })} /> :
          cmp.isPending || !res ? <div className="panel p-4 space-y-2">{ROWS.map((r) => <Sk key={r.label} className="h-8" />)}</div> : (
            <div className="panel rule-top overflow-x-auto rise">
              <table className="w-full text-sm">
                <thead><tr><th className="text-left p-3 eyebrow align-bottom w-44">Metric</th>
                  {res.deals.map((d) => (
                    <th key={d.id} className={cn("p-3 text-left align-bottom border-l border-border min-w-[170px]", d.id === res.winnerId && "bg-signal/5")}>
                      {d.id === res.winnerId && <div className="flex items-center gap-1 text-signal font-mono text-[10px] uppercase tracking-wider mb-1"><Crown className="h-3 w-3" />Preferred</div>}
                      <Link href={`/deals/${d.id}`} className="font-display text-lg font-normal hover:text-signal">{d.dealName}</Link>
                      <div className="text-[11px] text-muted-foreground font-normal">{d.market}</div>
                      <div className="mt-1.5"><Verdict v={d.report.verdict} /></div>
                      <p className="text-[11px] text-muted-foreground font-normal mt-1.5 max-w-[260px]">{d.report.verdictLine}</p>
                    </th>))}</tr></thead>
                <tbody>{ROWS.map((r) => {
                  const vals = res.deals.map(r.get);
                  const best = r.higher ? Math.max(...vals) : Math.min(...vals);
                  return (
                    <tr key={r.label} className="border-t border-dashed border-border">
                      <td className="p-3 text-[13px]">{r.label}</td>
                      {res.deals.map((d, i) => (
                        <td key={d.id} className={cn("p-3 num border-l border-border", d.id === res.winnerId && "bg-signal/5", vals[i] === best && "font-semibold text-gain")}>{r.fmt(vals[i])}</td>))}
                    </tr>);
                })}</tbody>
              </table>
              <div className="p-4 border-t-2 border-ink bg-muted/40"><div className="eyebrow">Desk note</div><p className="font-display text-lg mt-1">{res.summaryNote}</p></div>
            </div>)}
      {ids.length >= 2 && <div className="mt-3"><Btn variant="line" onClick={() => setIds([])}>Clear selection</Btn></div>}
    </>
  );
}
