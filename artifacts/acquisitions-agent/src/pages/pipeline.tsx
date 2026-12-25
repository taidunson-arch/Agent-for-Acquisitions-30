import { markPortfolioChanged } from "@/lib/refresh";
import {useIdentity} from "../access/identity";
import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useListDeals, useDeleteDeal, getListDealsQueryKey, getGetPortfolioSummaryQueryKey } from "@workspace/api-client-react";
import { Plus, Search, Trash2, Columns3, FileText, Flag } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { PageHead } from "@/components/shell";
import { Btn, Empty, ErrorState, Sk, Verdict } from "@/components/ui-kit";
import { NewDealDialog } from "@/components/new-deal-dialog";
import { usd, pct, bps, num, STAGES, STAGE_LABEL, STRATEGIES, STRATEGY_LABEL, ASSET_LABEL } from "@/lib/fmt";
import { cn } from "@/lib/utils";

export default function Pipeline() {
  const {role}=useIdentity();
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState("");
  const [strategy, setStrategy] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const [newOpen, setNewOpen] = useState(false);
  const [del, setDel] = useState<{ id: string; name: string } | null>(null);
  const params = { search: search || undefined, stage: stage || undefined, strategy: strategy || undefined };
  const { data, isLoading, isError, refetch } = useListDeals(params);
  const delMut = useDeleteDeal();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [, nav] = useLocation();

  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= 5 ? s : [...s, id]));
  const doDelete = () => {
    if (!del) return;
    delMut.mutate({ id: del.id }, {
      onSuccess: () => {
        markPortfolioChanged(qc); qc.invalidateQueries({ queryKey: getListDealsQueryKey() });
        qc.invalidateQueries({ queryKey: getGetPortfolioSummaryQueryKey() });
        setSel((s) => s.filter((x) => x !== del.id));
        toast({ title: "Deal removed", description: del.name });
        setDel(null);
      },
      onError: () => toast({ title: "Delete failed", variant: "destructive" }),
    });
  };

  return (
    <>
      <PageHead kicker="Pipeline · All files" title="Deal pipeline">
        <Btn variant="line" onClick={()=>nav("/intake")}><FileText size={15}/>Broker package</Btn>
        <Btn variant="signal" onClick={() => setNewOpen(true)} data-testid="button-new-deal"><Plus className="h-3.5 w-3.5" />New intake</Btn>
      </PageHead>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input data-testid="input-search" className="field pl-8" placeholder="Search name, address, market, sponsor" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select data-testid="select-strategy-filter" className="field !w-auto" value={strategy} onChange={(e) => setStrategy(e.target.value)}>
          <option value="">All strategies</option>{STRATEGIES.map((s) => <option key={s} value={s}>{STRATEGY_LABEL[s]}</option>)}
        </select>
      </div>
      <div className="flex flex-wrap gap-1 mb-4">
        {["", ...STAGES].map((s) => (
          <button key={s || "all"} data-testid={`filter-stage-${s || "all"}`} onClick={() => setStage(s)}
            className={cn("px-2.5 py-1 text-[11px] font-mono uppercase tracking-wider border transition-colors rounded-sm", stage === s ? "bg-ink text-background border-ink" : "border-border hover:border-ink/50 bg-card")}>
            {s ? STAGE_LABEL[s] : "All"}
          </button>))}
      </div>

      {isError ? <ErrorState onRetry={() => refetch()} /> : (
        <div className="panel rule-top overflow-x-auto">
          {isLoading ? <div className="p-4 space-y-2">{Array.from({ length: 8 }).map((_, i) => <Sk key={i} className="h-9" />)}</div> :
            !data?.length ? <Empty title={search || stage || strategy ? "No files match" : "Pipeline is empty"} body={search || stage || strategy ? "Loosen a filter or clear the search." : "Every great acquisition starts as an intake. Open the first file."}
              action={<Btn variant="signal" onClick={() => setNewOpen(true)}><Plus className="h-3.5 w-3.5" />New intake</Btn>} /> : (
              <table className="dt w-full">
                <thead><tr><th className="!pl-4">Deal</th><th>Stage</th><th>Verdict</th><th>Score</th><th>Basis</th><th>Units</th><th>IRR</th><th>EMx</th><th>YoC</th><th>Spread</th><th>DSCR</th><th>Conf.</th><th>Docs/Flags</th><th></th></tr></thead>
                <tbody>{data.map((d, i) => {
                  const on = sel.includes(d.id);
                  return (
                    <tr key={d.id} className={cn("rise", on && "[&>td]:bg-signal/5")} style={{ animationDelay: `${i * 25}ms` }}>
                      <td className="!pl-4">
                        <div className="flex items-center gap-3">
                          <input type="checkbox" data-testid={`checkbox-select-${d.id}`} checked={on} onChange={() => toggle(d.id)} className="accent-[hsl(var(--signal))] h-3.5 w-3.5" />
                          <div><Link href={`/deals/${d.id}`} className="font-sans text-[13px] font-medium hover:text-signal" data-testid={`link-deal-${d.id}`}>{d.dealName}</Link>
                          <Link href={`/execution/${d.id}`} className="ml-2 text-xs underline">Execution</Link>
                            <div className="text-[10px] text-muted-foreground font-sans">{d.market}{d.submarket ? ` / ${d.submarket}` : ""} · {ASSET_LABEL[d.assetType]} · {STRATEGY_LABEL[d.strategy]}</div></div>
                        </div>
                      </td>
                      <td><span className="text-[10px] uppercase tracking-wider">{STAGE_LABEL[d.stage]}</span></td>
                      <td><Verdict v={d.verdict} /></td>
                      <td className="font-semibold">{num(d.score)}</td><td>{usd(d.totalDevelopmentCost)}</td><td>{d.units}</td>
                      <td className="text-gain">{pct(d.leveredIrrPct)}</td><td>{d.equityMultiple.toFixed(2)}x</td><td>{pct(d.stabilizedYocPct, 2)}</td><td>{bps(d.devSpreadBps)}</td>
                      <td className={d.year1Dscr < 1.25 ? "text-signal" : ""}>{d.year1Dscr.toFixed(2)}</td><td>{pct(d.modelConfidencePct, 0)}</td>
                      <td><span className="inline-flex items-center gap-2"><span className="inline-flex items-center gap-0.5"><FileText className="h-3 w-3" />{d.documentsCount}</span><span className={cn("inline-flex items-center gap-0.5", d.openFlagsCount && "text-signal")}><Flag className="h-3 w-3" />{d.openFlagsCount}</span></span></td>
                      <td>{role==="admin"&&<button data-testid={`button-delete-${d.id}`} onClick={() => setDel({ id: d.id, name: d.dealName })} className="p-1 text-muted-foreground hover:text-signal transition-colors"><Trash2 className="h-3.5 w-3.5" /></button>}</td>
                    </tr>);
                })}</tbody>
              </table>)}
        </div>)}

      <div className={cn("fixed bottom-6 left-1/2 -translate-x-1/2 z-30 transition-all duration-300", sel.length ? "translate-y-0 opacity-100" : "translate-y-24 opacity-0 pointer-events-none")}>
        <div className="flex items-center gap-4 bg-ink text-background pl-5 pr-2 py-2 shadow-xl rounded-sm">
          <span className="num text-xs">{sel.length} selected <span className="opacity-50">/ 5 max</span></span>
          <button className="text-[11px] opacity-60 hover:opacity-100" onClick={() => setSel([])} data-testid="button-clear-selection">Clear</button>
          <Btn variant="signal" disabled={sel.length < 2} onClick={() => nav(`/compare?ids=${sel.join(",")}`)} data-testid="button-compare"><Columns3 className="h-3.5 w-3.5" />Compare</Btn>
        </div>
      </div>

      <NewDealDialog open={newOpen} onOpenChange={setNewOpen} />
      <AlertDialog open={!!del} onOpenChange={(o) => !o && setDel(null)}>
        <AlertDialogContent className="rounded-sm">
          <AlertDialogTitle className="font-display text-2xl font-normal">Remove {del?.name}?</AlertDialogTitle>
          <AlertDialogDescription>The deal file, documents, comps, checklist, execution records, and deal learning history will be permanently deleted.</AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete">Keep</AlertDialogCancel>
            <AlertDialogAction data-testid="button-confirm-delete" onClick={(e) => { e.preventDefault(); doDelete(); }} className="bg-signal hover:bg-signal/90">{delMut.isPending ? "Removing…" : "Delete deal"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
