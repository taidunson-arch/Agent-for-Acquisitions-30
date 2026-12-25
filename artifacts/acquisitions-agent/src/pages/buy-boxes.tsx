import { markPortfolioChanged } from "@/lib/refresh";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useListBuyBoxes, useCreateBuyBox, useUpdateBuyBox, getListBuyBoxesQueryKey } from "@workspace/api-client-react";
import type { BuyBox, BuyBoxInput, DealStrategy } from "@workspace/api-client-react";
import { Plus, Pencil, Star } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { PageHead } from "@/components/shell";
import { Btn, Empty, ErrorState, Sk } from "@/components/ui-kit";
import { STRATEGIES, STRATEGY_LABEL, pct, bps, mult } from "@/lib/fmt";

const BLANK: BuyBoxInput = { name: "", versionTag: "v1.0", strategy: "value_add", minLeveredIrrPct: 15, minEquityMultiple: 1.75, minDevSpreadBps: 125, minDscr: 1.25, maxLtcPct: 65, maxMarketConcentrationCount: 3, maxAssetTypeConcentrationCount: 4, strongAdvantageScore: 75, negotiateScore: 55, isDefault: false };
const NUMS: [keyof BuyBoxInput, string][] = [
  ["minLeveredIrrPct", "Min levered IRR %"], ["minEquityMultiple", "Min EMx"], ["minDevSpreadBps", "Min dev spread bps"], ["minDscr", "Min DSCR"], ["maxLtcPct", "Max LTC %"],
  ["maxMarketConcentrationCount", "Max deals / market"], ["maxAssetTypeConcentrationCount", "Max deals / asset type"], ["strongAdvantageScore", "Strong advantage score"], ["negotiateScore", "Negotiate score"],
];

export default function BuyBoxes() {
  const { data, isLoading, isError, refetch } = useListBuyBoxes();
  const [edit, setEdit] = useState<BuyBox | null>(null);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<BuyBoxInput>(BLANK);
  const create = useCreateBuyBox();
  const update = useUpdateBuyBox();
  const qc = useQueryClient();
  const { toast } = useToast();

  const start = (b?: BuyBox) => {
    setEdit(b ?? null);
    setF(b ? { name: b.name, versionTag: b.versionTag, strategy: b.strategy, minLeveredIrrPct: b.minLeveredIrrPct, minEquityMultiple: b.minEquityMultiple, minDevSpreadBps: b.minDevSpreadBps, minDscr: b.minDscr, maxLtcPct: b.maxLtcPct, maxMarketConcentrationCount: b.maxMarketConcentrationCount, maxAssetTypeConcentrationCount: b.maxAssetTypeConcentrationCount, strongAdvantageScore: b.strongAdvantageScore, negotiateScore: b.negotiateScore, isDefault: b.isDefault } : BLANK);
    setOpen(true);
  };
  const done = (msg: string) => { markPortfolioChanged(qc); qc.invalidateQueries({ queryKey: getListBuyBoxesQueryKey() }); toast({ title: msg, description: `${f.name} · ${f.versionTag}` }); setOpen(false); };
  const err = () => toast({ title: "Save failed", variant: "destructive" });
  const save = () => edit ? update.mutate({ id: edit.id, data: f }, { onSuccess: () => done("Buy box revised"), onError: err }) : create.mutate({ data: f }, { onSuccess: () => done("Buy box published"), onError: err });
  const pending = create.isPending || update.isPending;

  return (
    <>
      <PageHead kicker="Governance · Investment criteria" title="Buy boxes">
        <Btn variant="signal" onClick={() => start()} data-testid="button-new-buybox"><Plus className="h-3.5 w-3.5" />New version</Btn>
      </PageHead>
      {isError ? <ErrorState onRetry={() => refetch()} /> : isLoading ? <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">{[0, 1, 2].map((i) => <Sk key={i} className="h-64" />)}</div> :
        !data?.length ? <div className="panel"><Empty title="No criteria published" body="Define the hurdles every deal must clear before it reaches committee." action={<Btn variant="signal" onClick={() => start()}>Publish first buy box</Btn>} /></div> : (
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
            {data.map((b, i) => (
              <article key={b.id} data-testid={`card-buybox-${b.id}`} className="panel rise group hover:-translate-y-0.5 hover:shadow-lg transition-all duration-300" style={{ animationDelay: `${i * 50}ms` }}>
                <div className={`h-1 ${b.isDefault ? "bg-signal" : "bg-ink"}`} />
                <div className="p-4 flex items-start justify-between">
                  <div><div className="eyebrow">{STRATEGY_LABEL[b.strategy]} · {b.versionTag}</div><h3 className="font-display text-2xl leading-tight">{b.name}</h3></div>
                  <div className="flex items-center gap-1">
                    {b.isDefault && <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase text-signal"><Star className="h-3 w-3 fill-current" />Default</span>}
                    {b.id.startsWith("policy-")?<span className="eyebrow">Locked</span>:<button data-testid={`button-edit-buybox-${b.id}`} onClick={() => start(b)} className="p-1.5 hover:bg-muted rounded-sm"><Pencil className="h-3.5 w-3.5" /></button>}
                  </div>
                </div>
                <dl className="grid grid-cols-2 border-t border-border">
                  {[["IRR floor", pct(b.minLeveredIrrPct)], ["EMx floor", mult(b.minEquityMultiple)], ["Spread floor", bps(b.minDevSpreadBps)], ["DSCR floor", b.minDscr.toFixed(2)], ["LTC cap", pct(b.maxLtcPct, 0)], ["Mkt / asset cap", `${b.maxMarketConcentrationCount} / ${b.maxAssetTypeConcentrationCount}`], ["Strong ≥", String(b.strongAdvantageScore)], ["Negotiate ≥", String(b.negotiateScore)]].map(([k, v]) => (
                    <div key={k} className="px-4 py-2 border-b border-r border-dashed border-border even:border-r-0"><dt className="eyebrow">{k}</dt><dd className="num text-sm">{v}</dd></div>))}
                </dl>
                <div className="px-4 py-2 text-[10px] font-mono text-muted-foreground">Revised {new Date(b.updatedAt).toLocaleDateString()}</div>
              </article>))}
          </div>)}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl p-0 gap-0 rounded-sm">
          <div className="px-6 pt-6 pb-4 border-b-2 border-ink">
            <DialogTitle className="font-display text-3xl font-normal">{edit ? "Revise criteria" : "Publish criteria"}</DialogTitle>
            <DialogDescription>Bump the version tag on material changes so IC memos stay traceable.</DialogDescription>
          </div>
          <div className="p-6 grid grid-cols-2 md:grid-cols-3 gap-3">
            <label className="col-span-2 md:col-span-1"><span className="eyebrow">Name</span><input data-testid="input-bb-name" className="field mt-1" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
            <label><span className="eyebrow">Version</span><input data-testid="input-bb-version" className="field mt-1 num" value={f.versionTag} onChange={(e) => setF({ ...f, versionTag: e.target.value })} /></label>
            <label><span className="eyebrow">Strategy</span><select data-testid="select-bb-strategy" className="field mt-1" value={f.strategy} onChange={(e) => setF({ ...f, strategy: e.target.value as DealStrategy })}>{STRATEGIES.map((s) => <option key={s} value={s}>{STRATEGY_LABEL[s]}</option>)}</select></label>
            {NUMS.map(([k, l]) => (
              <label key={k}><span className="eyebrow">{l}</span><input data-testid={`input-bb-${k}`} type="number" step="any" className="field mt-1 num" value={f[k] as number} onChange={(e) => setF({ ...f, [k]: Number(e.target.value) })} /></label>))}
            <label className="col-span-2 md:col-span-3 flex items-center gap-2 text-sm mt-1"><input type="checkbox" data-testid="checkbox-bb-default" checked={!!f.isDefault} onChange={(e) => setF({ ...f, isDefault: e.target.checked })} className="accent-[hsl(var(--signal))]" />Set as desk default</label>
          </div>
          <div className="flex justify-end gap-2 px-6 py-4 bg-muted/60 border-t border-border">
            <Btn variant="ghost" onClick={() => setOpen(false)}>Cancel</Btn>
            <Btn variant="signal" disabled={!f.name || !f.versionTag || pending} onClick={save} data-testid="button-save-buybox">{pending ? "Saving…" : edit ? "Save revision" : "Publish"}</Btn>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
