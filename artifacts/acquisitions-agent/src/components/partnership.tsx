import { useState } from "react";
import { ChevronDown, Layers3 } from "lucide-react";
import type {
  DealAssumptions as A,
  PartnershipTerms as Terms,
  WaterfallResult,
} from "@workspace/api-client-react";
import { Btn } from "./ui-kit";
import { usd, pct } from "@/lib/fmt";

export function partnershipIssue(a: A) {
  const p = a.partnership;
  if (!p) return "";
  if (!(a.holdYears >= 3 && a.holdYears <= 10 && Number.isInteger(a.holdYears)))
    return "Select a whole 3–10 year hold.";
  if (!(
    a.lpEquitySplitPct > 0 &&
    a.lpEquitySplitPct < 100 &&
    a.lpEquitySplitPct >= a.hurdle1LpSplitPct &&
    a.hurdle1LpSplitPct >= a.hurdle2LpSplitPct &&
    a.hurdle2LpSplitPct >= p.residualLpPct &&
    a.hurdle2LpSplitPct > 0
  ))
    return "LP shares must step down from common equity through both hurdles to the residual.";
  if (!(
    a.prefReturnPct >= 0 &&
    a.prefReturnPct < a.hurdle1IrrPct &&
    a.hurdle1IrrPct < a.hurdle2IrrPct &&
    a.hurdle2IrrPct <= 100
  ))
    return "Set increasing LP return hurdles up to 100%.";
  if (p.catchupPct && p.catchupPct <= 100 - a.lpEquitySplitPct)
    return "Catch-up target must exceed the GP common share, or use zero.";
  if (
    p.refiYear &&
    (p.refiYear >= a.holdYears ||
      p.refiLtvPct <= 0 ||
      p.refiCapPct <= 0 ||
      p.refiRatePct <= 0 ||
      a.amortYears <= 0 ||
      a.ratePct < 0 ||
      a.ioMonths < 0)
  )
    return "Refinance before sale with positive LTV, rate and cap rate. Check existing loan terms.";
  const max: Terms = {
    preferredPct: 90,
    couponPct: 50,
    catchupPct: 90,
    residualLpPct: 100,
    managementPct: 10,
    refiYear: 9,
    refiLtvPct: 90,
    refiRatePct: 40,
    refiCapPct: 30,
    refiFeePct: 10,
  };
  for (const k of Object.keys(max) as (keyof Terms)[])
    if (p[k] < 0 || p[k] > max[k])
      return `${labels[k]} must be between 0 and ${max[k]}.`;
  if (!Number.isInteger(p.refiYear)) return "Use a whole refinance year.";
  return "";
}
const labels: Record<keyof Terms, string> = {
  preferredPct: "Preferred % of equity",
  couponPct: "Annual coupon %",
  catchupPct: "GP catch-up target %",
  residualLpPct: "Residual LP %",
  managementPct: "Sponsor fee % of EGI",
  refiYear: "Year end (0 = off)",
  refiLtvPct: "Refi LTV %",
  refiRatePct: "Interest-only rate %",
  refiCapPct: "Valuation cap %",
  refiFeePct: "Loan fee %",
};
const common = {
  lpEquitySplitPct: "LP common %",
  prefReturnPct: "LP pref %",
  hurdle1IrrPct: "First IRR %",
  hurdle1LpSplitPct: "LP through first %",
  hurdle2IrrPct: "Second IRR %",
  hurdle2LpSplitPct: "LP through second %",
};
const defaults = (a: A): Terms => ({
  preferredPct: 0,
  couponPct: 10,
  catchupPct: 0,
  residualLpPct: Math.max(0, a.hurdle2LpSplitPct - 10),
  managementPct: 0,
  refiYear: 0,
  refiLtvPct: 65,
  refiRatePct: 6,
  refiCapPct: 5.5,
  refiFeePct: 1,
});
export function Partnership({
  a,
  change,
  w,
  dirty,
  busy,
  preview,
  run,
  save,
  reset,
  issue,
}: {
  a: A;
  change: (v: A) => void;
  w: WaterfallResult;
  dirty: boolean;
  busy: boolean;
  preview: boolean;
  run: () => void;
  save: () => void;
  reset: () => void;
  issue: string;
}) {
  const [open, setOpen] = useState(
    !!a.partnership ||
      new URLSearchParams(location.search).get("model") === "partnership",
  );
  const p = a.partnership;
  const [previous, remember] = useState(p);
  const result = w.partnership;
  const field = (key: keyof Terms | keyof typeof common) => {
    const custom = key in labels;
    return (
      <label key={key} className="block text-xs text-muted-foreground">
        {custom
          ? labels[key as keyof Terms]
          : common[key as keyof typeof common]}
        <input
          className="field num mt-1"
          type="number"
          step="any"
          value={
            custom ? p![key as keyof Terms] : a[key as keyof typeof common]
          }
          onChange={(e) => {
            const v = Number(e.target.value);
            change(
              custom
                ? { ...a, partnership: { ...p!, [key]: v } }
                : { ...a, [key]: v },
            );
          }}
        />
      </label>
    );
  };
  return (
    <section className="panel mb-4" id="partnership">
      <button
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="w-full flex flex-wrap gap-3 items-center text-left px-4 py-3"
      >
        <Layers3 size={19} className="text-signal" />
        <strong className="font-mono uppercase tracking-wider text-xs">
          Partnership structure
        </strong>
        <span className="text-sm text-muted-foreground">
          {p
            ? `${p.preferredPct}% preferred · ${a.lpEquitySplitPct}/${100 - a.lpEquitySplitPct} common`
            : "Preferred equity, promote & refinancing"}
        </span>
        <span className="eyebrow ml-auto">
          {p ? (dirty ? "Draft" : "Advanced") : "Standard"}
        </span>
        <ChevronDown size={16} className={open ? "rotate-180" : ""} />
      </button>
      {open && (
        <div className="border-t border-border p-4 space-y-4 text-sm">
          <div className="flex flex-wrap items-center gap-3">
            <Btn
              variant={p ? "line" : "ink"}
              disabled={busy}
              onClick={() => {
                if (p) remember(p);
                change({
                  ...a,
                  partnership: p ? undefined : (previous ?? defaults(a)),
                });
              }}
            >
              {p ? "Use standard waterfall" : "Model advanced terms"}
            </Btn>
            <span className="flex-1 min-w-[220px]">
              {p
                ? "Saving standard mode removes advanced terms. Common hurdles are shared."
                : "Test a new capital stack without changing the property valuation or maximum offer."}
            </span>
          </div>
          {p && (
            <fieldset disabled={busy} className="min-w-0 space-y-4">
              <div className="border-t border-border pt-3">
                <strong>01 · Preferred equity & sponsor</strong>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 my-2">
                  {field("preferredPct")}
                  {field("couponPct")}
                  {field("managementPct")}
                  {field("catchupPct")}
                </div>
                <p className="text-xs text-muted-foreground">
                  Sponsor fees come out of equity cash before distributions.
                  Exclude them from property expenses. Preferred capital earns a
                  simple cumulative coupon, paid before common equity. Principal
                  is due at refinance or sale.
                </p>
              </div>
              <div className="border-t border-border pt-3">
                <strong>02 · Common waterfall</strong>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 my-2">
                  {(Object.keys(common) as (keyof typeof common)[]).map(field)}
                  {field("residualLpPct")}
                </div>
                <p className="text-xs text-muted-foreground">
                  Common investors fund deficits pro rata. After capital and the
                  LP pref, 100% goes to the GP until its target share of
                  first-tier profits is reached (0 disables catch-up). LP IRR
                  hurdles then control the splits.
                </p>
              </div>
              <div className="border-t border-border pt-3">
                <strong>03 · Refinance</strong>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3 my-2">
                  {field("refiYear")}
                  {field("refiLtvPct")}
                  {field("refiRatePct")}
                  {field("refiCapPct")}
                  {field("refiFeePct")}
                </div>
                <p className="text-xs text-muted-foreground">
                  Loan sizing uses next year’s NOI, LTV, minimum DSCR and debt
                  yield. Interest-only payments start the following period. The
                  original DCF and maximum offer exclude this refinance.
                </p>
              </div>
            </fieldset>
          )}
          {(p || dirty) && (
            <div className="border-t border-border pt-3 flex items-center flex-wrap gap-2">
              <Btn disabled={busy || !!issue} onClick={run}>
                Calculate
              </Btn>
              <Btn
                variant="line"
                disabled={!dirty || busy || !!issue}
                onClick={save}
              >
                Save deal
              </Btn>
              <Btn
                variant="ghost"
                disabled={busy || (!dirty && !preview)}
                onClick={reset}
              >
                Reset
              </Btn>
              <span className={issue ? "text-signal" : "text-muted-foreground"}>
                {issue ||
                  (dirty
                    ? preview
                      ? "Unsaved preview"
                      : "Calculate to update results"
                    : "Saved terms")}
              </span>
            </div>
          )}
          {p && result && (!dirty || preview) && (
            <Allocation w={w} monthly={!!a.operatingPlan?.enabled} />
          )}
        </div>
      )}
    </section>
  );
}
function Allocation({ w, monthly }: { w: WaterfallResult; monthly: boolean }) {
  const c = w.partnership!;
  const stats = [
    ["LP IRR", pct(w.lpIrrPct, 2)],
    ["GP IRR excl. fees", pct(w.gpIrrPct, 2)],
    ["GP promote", usd(w.gpPromoteDollars)],
    ["Sponsor net profit", usd(c.sponsorProfit)],
    ["Preferred capital", usd(c.preferredCapital)],
    ["Preferred paid", usd(c.preferredPaid)],
    ["Preferred IRR", c.preferredCapital ? pct(c.preferredIrrPct, 2) : "—"],
    ["Unpaid at sale", usd(c.shortfall)],
    ["GP catch-up", usd(c.catchup)],
    ["Sponsor fees", usd(c.fees)],
    ["Net refinance", usd(c.refiNet)],
    ["Equity IRR before fees", pct(c.leveredIrrPct, 2)],
  ];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 lg:grid-cols-4 border-t-2 border-ink bg-muted/50">
        {stats.map(([label, v]) => (
          <div key={label} className="p-3 border-b border-border">
            <div className="eyebrow">{label}</div>
            <div className="num text-lg">{v}</div>
          </div>
        ))}
      </div>
      {c.shortfall > 0.005 && (
        <p role="alert" className="text-signal">
          Sale proceeds leave {usd(c.shortfall, false)} of preferred principal
          and coupon unpaid.
        </p>
      )}
      {!!c.refiYear && (
        <p className={c.refiNet < 0 ? "text-signal" : ""}>
          Year {c.refiYear}: {usd(c.refiLoan, false)} new loan −{" "}
          {usd(c.refiPayoff, false)} payoff − {usd(c.refiFees, false)} fees ={" "}
          {usd(c.refiNet, false)}{" "}
          {c.refiNet < 0 ? "funding gap" : "net proceeds"}.
        </p>
      )}
      <p className="text-xs">
        Sponsor profit equals GP distributions less contributions plus fees.
        Catch-up is part of GP distributions, not an extra payment. See
        Waterfall for tier splits.
      </p>
      <div className="max-h-80 overflow-auto">
        <table className="dt w-full whitespace-nowrap">
          <thead className="sticky top-0 bg-card">
            <tr>
              {[
                monthly ? "Month" : "Year",
                "Equity cash",
                "Fees",
                "Preferred",
                "LP",
                "GP",
                "Unpaid coupon",
                "Pref balance",
                "Net refi",
                "Debt service",
                "Exit payoff",
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {c.rows.map((r) => (
              <tr key={r.period}>
                <td>{r.period || "Close"}</td>
                {[
                  r.available,
                  r.fees,
                  r.preferred,
                  r.lp,
                  r.gp,
                  r.accrued,
                  r.outstanding,
                  r.refi,
                  r.service,
                  r.payoff,
                ].map((v, i) => (
                  <td key={i} className={v < 0 ? "text-signal" : ""}>
                    {usd(v, false)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        Equity cash includes debt service, net refinancing and exit payoff.
        Negative partner amounts are contributions.
      </p>
    </div>
  );
}
