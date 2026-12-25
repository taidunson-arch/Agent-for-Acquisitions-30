import type { SavedDeal } from "../../routes/acquisitions";
import type { AnalystInput } from "@workspace/api-zod";

const dollars = (n: number) =>
  "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
export function resolveEvidence(d: SavedDeal, mode: AnalystInput["mode"]) {
  const r = d.report,
    m = r.metrics,
    debt = r.debtSizing;
  const records: string[] = [];
  const a = d.assumptions,
    ic = mode === "committee",
    stress = mode === "downside";
  const plan = a.operatingPlan?.enabled ? a.operatingPlan : undefined;
  const partner = r.waterfall?.partnership;
  if (mode === "screening" || ic || stress) {
    records.push(
      `Buy box · ${r.buyBoxVersion} · ${r.verdict}: ${r.verdictLine}`,
      r.bidAnalysis?.reason
        ? `No bid · ${r.bidAnalysis.reason}`
        : `Offer model · Binding: ${r.bidAnalysis?.binding} · Ask ${dollars(d.assumptions.askingPrice)} · Target ${dollars(m.targetOffer)} · Ceiling ${dollars(m.ceilingOffer)}`,
    );
    for (const g of r.bidAnalysis?.gates ?? [])
      records.push(
        `Bid gate · ${g.name} minimum ${g.threshold}${g.unit} · Price limit ${g.limit === null ? "nonbinding" : dollars(g.limit)} · At maximum bid ${g.atBid === null ? "not available" : g.atBid + g.unit}${g.year ? " · year " + g.year : ""}`,
      );
    if (m.leveredIrrPct != null)
      records.push(
        `At ask · Levered IRR ${m.leveredIrrPct}% · Multiple ${m.equityMultiple}x · Spread ${m.devSpreadBps} bps · Model confidence ${r.modelConfidencePct}%`,
      );
    if (!stress)
      for (const x of r.portfolioChecks ?? [])
        records.push(
          `Portfolio · ${x.dimension} · ${x.withinLimit ? "within limit" : "outside limit"} · ${x.note}`,
        );
  }
  if (mode === "debt" || ic || stress) {
    records.push(
      `Base debt · ${debt.bindingConstraint} · Loan ${dollars(debt.bindingLoanAmount)} · Year one DSCR ${m.year1Dscr}x · Stabilized DSCR ${m.stabilizedDscr}x`,
    );
    if (a.ratePct != null)
      records.push(
        `Acquisition terms · ${a.ratePct}% · ${a.ioMonths} months IO · ${a.amortYears} years amortization · IO service ${dollars(debt.ioAnnualDebtService)} · Amortizing service ${dollars(debt.amortAnnualDebtService)} · DSCR floor ${a.minDscr}x · Yield floor ${a.minDebtYieldPct}%`,
      );
    if (debt.actualLtcPct != null)
      records.push(
        `Loan sizing · Actual LTC ${debt.actualLtcPct}% · LTV ${debt.actualLtvPct}% · Limits: LTC ${dollars(debt.ltcConstrainedLoan)}, LTV ${dollars(debt.ltvConstrainedLoan)}, DSCR ${dollars(debt.dscrConstrainedLoan)}, debt yield ${dollars(debt.debtYieldConstrainedLoan)}`,
      );
    if (r.cashFlows?.length && debt.bindingLoanAmount > 0) {
      const weak = r.cashFlows
        .filter((y) => y.debtService > 0)
        .sort((a, b) => a.dscr - b.dscr)[0];
      if (weak)
        records.push(
          `Lowest acquisition DSCR · Year ${weak.year} · ${weak.dscr}x · Debt yield ${weak.debtYieldPct}% · NOI ${dollars(weak.noi)} · Service ${dollars(weak.debtService)}`,
        );
    }
    if (partner?.refiYear && a.partnership) {
      const t = a.partnership;
      records.push(
        `Conditional year ${partner.refiYear} refinance · ${t.refiRatePct}% IO · Cap ${t.refiCapPct}% · LTV limit ${t.refiLtvPct}% · New loan ${dollars(partner.refiLoan)} · Payoff ${dollars(partner.refiPayoff)} · Fees ${dollars(partner.refiFees)} · Net ${dollars(partner.refiNet)} · Excluded from bid`,
      );
      const service = (partner.refiLoan * t.refiRatePct) / 100;
      if (service > 0)
        for (const y of r.cashFlows.slice(partner.refiYear))
          records.push(
            `Replacement financing · Year ${y.year} · DSCR ${(y.noi / service).toFixed(2)}x · IO service ${dollars(service)}`,
          );
    } else records.push("No refinance modeled");
    if (r.monthlyFlows) {
      const rows = r.monthlyFlows;
      const trough = rows.reduce((low, y) =>
        low.noi - low.debtService < y.noi - y.debtService ? low : y,
      );
      records.push(
        `Monthly underwriting · Prefunded unit turns ${dollars(rows.reduce((n, m) => n + m.renovation, 0))} · Peak offline ${Math.max(...rows.map((m) => m.offline))} units · Lowest operating cash flow after debt service ${dollars(Math.round(trough.noi - trough.debtService))} in month ${trough.month} · Returns annualized from monthly amounts`,
      );
    }
  }
  if (stress || ic) {
    if (partner) {
      const calls = partner.rows.slice(1).filter((x) => x.lp + x.gp < 0);
      records.push(
        `Base partnership · Preferred unpaid at sale ${dollars(partner.shortfall)} · Common calls after close ${dollars(calls.reduce((s, x) => s - x.lp - x.gp, 0))} · Sponsor fees ${dollars(partner.fees)}`,
      );
    }
    for (const s of r.scenarios)
      records.push(
        `${s.name} · Rent growth ${s.rentGrowthPct}% · Exit cap ${s.exitCapPct}% · Hard cost change ${s.hardCostDeltaPct}% · Levered IRR ${s.leveredIrrPct}% · Equity multiple ${s.equityMultiple}x`,
      );
  }
  if (mode === "market" || ic) {
    const comps = d.comps ?? [];
    const avg = (key: "market" | "rent") =>
      plan
        ? plan.rentRoll.reduce((s, r) => s + r[key] * r.count, 0) / a.units
        : key === "market"
          ? a.marketRent
          : a.currentRent;
    if (m.pricePerUnit != null)
      records.push(
        `Subject · ${d.market} / ${d.submarket || "submarket unknown"} · ${a.units} units · Asking ${dollars(m.pricePerUnit)}/unit · In place ${dollars(avg("rent"))} · Modeled market ${dollars(avg("market"))} · Exit cap ${a.exitCapPct}%`,
      );
    records.push(
      `Saved comparables · ${comps.length} on file · Showing up to 12 nearest · Not independently verified or live market data`,
    );
    const amount = (v: number | null) => (v == null ? "unknown" : dollars(v));
    for (const c of [...comps]
      .sort((a, b) => (a.distanceMi ?? Infinity) - (b.distanceMi ?? Infinity))
      .slice(0, 12))
      records.push(
        `Comp · ${c.address.slice(0, 120)} · ${c.distanceMi ?? "unknown"} mi · Built ${c.yearBuilt ?? "unknown"} · ${c.units ?? "unknown"} units · Sale ${c.saleDate ?? "undated"} · ${amount(c.pricePerUnit)}/unit · Rent ${amount(c.avgRent)} · Cap ${c.capRatePct ?? "unknown"}% · ${c.source?.slice(0, 100) || "source unknown"}`,
      );
  }
  if (mode === "sources" || ic) {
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
    if (d.documents.length) {
      for (const e of plan?.expenses.slice(0, 20) ?? [])
        records.push(
          `Expense bridge · ${e.label} · T-12 ${e.trailing == null ? "unknown" : dollars(e.trailing)} · Broker ${e.broker == null ? "unknown" : dollars(e.broker)} · Modeled ${dollars(e.annualCost)}`,
        );
      for (const x of r.computationAudit ?? [])
        if (!x.passed)
          records.push(
            `Arithmetic exception · ${x.metric} · ${x.varianceBps} bps variance`,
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
    const p = r.waterfall.partnership;
    if (p)
      records.push(
        `Preferred equity ${dollars(p.preferredCapital)} · unpaid at sale ${dollars(p.shortfall)} · GP catch-up ${dollars(p.catchup)} · sponsor profit including fees ${dollars(p.sponsorProfit)} · net refinance ${dollars(p.refiNet)} (excluded from acquisition bid)`,
      );
    for (const x of d.checklist
      .filter((x) => x.status === "flagged")
      .slice(0, 5))
      records.push(
        `Flagged diligence · ${x.title.slice(0, 150)} · ${x.notes?.slice(0, 250) ?? ""}`,
      );
  }
  return Object.fromEntries(records.map((text, i) => ["E" + (i + 1), text]));
}
