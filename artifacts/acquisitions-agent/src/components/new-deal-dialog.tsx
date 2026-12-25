import { markPortfolioChanged } from "@/lib/refresh";
import {validationMessage} from "@/lib/validation";
import { useState } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useCreateDeal, useListBuyBoxes, getListDealsQueryKey, getGetPortfolioSummaryQueryKey } from "@workspace/api-client-react";
import type { AssetType, DealAssumptions, DealStrategy } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Btn } from "@/components/ui-kit";
import { ASSETS, ASSET_LABEL, STRATEGIES, STRATEGY_LABEL } from "@/lib/fmt";

export const DEFAULT_ASSUMPTIONS: DealAssumptions = {
  askingPrice: 18500000, landOrArvValue: 4200000, hardCosts: 3150000, softCostsPct: 18, contingencyPct: 6, closingCostPct: 2.1,
  units: 124, totalSqft: 112400, currentRent: 1485, marketRent: 1690, vacancyPct: 6.5, concessionsPct: 1.2, opexRatioPct: 41.5,
  ancillaryPct: 4.2, capexReservePerUnit: 325, rentGrowthPct: 3.4, opexGrowthPct: 3.1, holdYears: 5, exitCapPct: 5.65,
  dispositionCostPct: 1.75, ltcPct: 65, maxLtvPct: 65, ratePct: 6.35, amortYears: 30, ioMonths: 24, minDscr: 1.25,
  minDebtYieldPct: 8.5, lpEquitySplitPct: 90, prefReturnPct: 8, hurdle1IrrPct: 14, hurdle1LpSplitPct: 80, hurdle2IrrPct: 18, hurdle2LpSplitPct: 65,
};

const KEY_FIELDS: [Exclude<keyof DealAssumptions,"operatingPlan"|"partnership">, string][] = [
  ["askingPrice", "Asking price ($)"], ["hardCosts", "Hard costs ($)"], ["units", "Units"], ["totalSqft", "Total SF"],
  ["currentRent", "In-place rent ($/mo)"], ["marketRent", "Market rent ($/mo)"], ["exitCapPct", "Exit cap (%)"], ["holdYears", "Hold (yrs)"],
];

export function NewDealDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const [, nav] = useLocation();
  const { toast } = useToast();
  const create = useCreateDeal();
  const { data: boxes } = useListBuyBoxes();
  const [f, setF] = useState({ dealName: "", address: "", market: "", submarket: "", assetType: "multifamily" as AssetType, strategy: "value_add" as DealStrategy, sponsorName: "", brokerName: "", buyBoxId: "" });
  const [a, setA] = useState<DealAssumptions>(DEFAULT_ASSUMPTIONS);
  const valid = f.dealName.trim() && f.address.trim() && f.market.trim();

  const submit = () => {
    create.mutate(
      { data: { ...f, submarket: f.submarket || undefined, sponsorName: f.sponsorName || undefined, brokerName: f.brokerName || undefined, buyBoxId: f.buyBoxId || undefined, stage: "intake", assumptions: a } },
      {
        onSuccess: (d) => {
          markPortfolioChanged(qc); qc.invalidateQueries({ queryKey: getListDealsQueryKey() });
          qc.invalidateQueries({ queryKey: getGetPortfolioSummaryQueryKey() });
          toast({ title: "Deal underwritten", description: `${d.dealName} — ${d.report.verdict}` });
          onOpenChange(false);
          nav(`/deals/${d.id}`);
        },
        onError: e => toast({ title: "Intake failed", description: validationMessage(e), variant: "destructive" }),
      },
    );
  };

  const T = (k: keyof typeof f, label: string, ph?: string) => (
    <label className="block">
      <span className="eyebrow">{label}</span>
      <input data-testid={`input-${k}`} className="field mt-1" placeholder={ph} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </label>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl p-0 gap-0 rounded-sm max-h-[90dvh] overflow-y-auto">
        <div className="px-6 pt-6 pb-4 border-b-2 border-ink">
          <div className="eyebrow">New intake · Ref pending</div>
          <DialogTitle className="font-display text-3xl font-normal">Open a deal file</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">Initial underwriting runs on save. Refine every assumption on the workbench.</DialogDescription>
        </div>
        <div className="p-6 grid md:grid-cols-2 gap-4">
          {T("dealName", "Deal name *", "The Calloway at Mueller")}
          {T("address", "Address *", "1907 Aldrich St, Austin TX")}
          {T("market", "Market *", "Austin")}
          {T("submarket", "Submarket", "Mueller / East")}
          <label className="block"><span className="eyebrow">Asset type</span>
            <select data-testid="select-assetType" className="field mt-1" value={f.assetType} onChange={(e) => setF({ ...f, assetType: e.target.value as AssetType })}>
              {ASSETS.map((x) => <option key={x} value={x}>{ASSET_LABEL[x]}</option>)}
            </select></label>
          <label className="block"><span className="eyebrow">Strategy</span>
            <select data-testid="select-strategy" className="field mt-1" value={f.strategy} onChange={(e) => setF({ ...f, strategy: e.target.value as DealStrategy })}>
              {STRATEGIES.map((x) => <option key={x} value={x}>{STRATEGY_LABEL[x]}</option>)}
            </select></label>
          {T("sponsorName", "Sponsor")}
          {T("brokerName", "Broker")}
          <label className="block md:col-span-2"><span className="eyebrow">Buy box</span>
            <select data-testid="select-buyBox" className="field mt-1" value={f.buyBoxId} onChange={(e) => setF({ ...f, buyBoxId: e.target.value })}>
              <option value="">Default buy box</option>
              {boxes?.map((b) => <option key={b.id} value={b.id}>{b.name} · {b.versionTag}</option>)}
            </select></label>
        </div>
        <div className="px-6 pb-6">
          <div className="eyebrow mb-2 border-t border-border pt-4">Headline assumptions</div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {KEY_FIELDS.map(([k, l]) => (
              <label key={k} className="block"><span className="text-[11px] text-muted-foreground">{l}</span>
                <input data-testid={`input-a-${k}`} type="number" step="any" className="field num mt-1" value={a[k]} onChange={(e) => setA({ ...a, [k]: Number(e.target.value) })} />
              </label>
            ))}
          </div>
        </div>
        <div className="flex justify-end gap-2 px-6 py-4 bg-muted/60 border-t border-border">
          <Btn variant="ghost" onClick={() => onOpenChange(false)} data-testid="button-cancel">Cancel</Btn>
          <Btn variant="signal" disabled={!valid || create.isPending} onClick={submit} data-testid="button-create-deal">
            {create.isPending ? "Underwriting…" : "Create & underwrite"}
          </Btn>
        </div>
      </DialogContent>
    </Dialog>
  );
}
