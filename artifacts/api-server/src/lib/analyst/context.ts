import type { SavedDeal } from "../../routes/acquisitions";
import type { AnalystInput } from "@workspace/api-zod";

const dollars = (n: number) => "$" + n.toLocaleString("en-US");
export function resolveEvidence(d: SavedDeal, mode: AnalystInput["mode"]) {
  const r = d.report,
    m = r.metrics,
    debt = r.debtSizing;
  const records: string[] = [];
  if (mode !== "sources") {
    records.push(
      `Buy box · ${r.buyBoxVersion} · ${r.verdict}: ${r.verdictLine}`,
      r.bidAnalysis?.reason ? `No bid · ${r.bidAnalysis.reason}` : `Offer model · Binding: ${r.bidAnalysis?.binding} · Ask ${dollars(d.assumptions.askingPrice)} · Target ${dollars(m.targetOffer)} · Ceiling ${dollars(m.ceilingOffer)}`,
      `Base debt · ${debt.bindingConstraint} · Loan ${dollars(debt.bindingLoanAmount)} · Year one DSCR ${m.year1Dscr}x · Stabilized DSCR ${m.stabilizedDscr}x`,
    );
    if(r.monthlyFlows){
      const rows=r.monthlyFlows;
      const trough=rows.reduce((low,y)=>low.noi-low.debtService<y.noi-y.debtService?low:y);
      records.push(`Monthly underwriting · Prefunded unit turns ${dollars(rows.reduce((n,m)=>n+m.renovation,0))} · Peak offline ${Math.max(...rows.map(m=>m.offline))} units · Lowest operating cash flow after debt service ${dollars(Math.round(trough.noi-trough.debtService))} in month ${trough.month} · Returns annualized from monthly amounts`);
    }
    for (const s of r.scenarios)
      records.push(
        `${s.name} · Rent growth ${s.rentGrowthPct}% · Exit cap ${s.exitCapPct}% · Hard cost change ${s.hardCostDeltaPct}% · Levered IRR ${s.leveredIrrPct}% · Equity multiple ${s.equityMultiple}x`,
      );
  }
  if (mode !== "downside") {
    const types = ["om", "rent_roll", "t12"];
    const missing = types.filter(
      (t) => !d.documents.some((doc) => doc.docType === t),
    );
    records.push(
      `Document register · Missing: ${missing.join(", ") || "none"} · Extracts only`,
    );
    for (const type of types) {
      const doc = d.documents.find((x) => x.docType === type);
      if (!doc) continue;
      records.push(
        `${type.toUpperCase()} · ${doc.fileName.slice(0, 120)} · Uploaded ${doc.uploadedAt.slice(0, 10)} · ${doc.summary?.slice(0, 400) || "No summary"} · ${(doc.redFlags ?? []).join("; ").slice(0, 350)}`,
      );
    }
    if (d.documents.length)
      for (const x of r.reconciliation) {
        records.push(
          `Reconciliation · ${x.field} · OM ${x.omValue ?? "unknown"} · Rent roll ${x.rentRollValue ?? "unknown"} · T-12 ${x.t12Value ?? "unknown"} · ${x.note}`,
        );
      }
  }
  if (mode === "committee") {
    records.push(
      `Base waterfall · LP IRR ${r.waterfall.lpIrrPct}% · GP IRR ${r.waterfall.gpIrrPct}% · Promote ${dollars(r.waterfall.gpPromoteDollars)}`,
    );
    const p=r.waterfall.partnership;
    if(p)records.push(`Preferred equity ${dollars(p.preferredCapital)} · unpaid at sale ${dollars(p.shortfall)} · GP catch-up ${dollars(p.catchup)} · sponsor profit including fees ${dollars(p.sponsorProfit)} · net refinance ${dollars(p.refiNet)} (excluded from acquisition bid)`);
    for (const x of d.checklist
      .filter((x) => x.status === "flagged")
      .slice(0, 5))
      records.push(
        `Flagged diligence · ${x.title.slice(0, 150)} · ${x.notes?.slice(0, 250) ?? ""}`,
      );
  }
  return Object.fromEntries(records.map((text, i) => ["E" + (i + 1), text]));
}
