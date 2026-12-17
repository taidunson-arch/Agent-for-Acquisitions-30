export const usd = (n: number | null | undefined, compact = true) => {
  if (n == null || !isFinite(n)) return "—";
  if (compact) {
    const a = Math.abs(n);
    if (a >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
    if (a >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
    if (a >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  }
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
};
export const pct = (n: number | null | undefined, d = 1) => (n == null || !isFinite(n) ? "—" : `${n.toFixed(d)}%`);
export const bps = (n: number | null | undefined) => (n == null || !isFinite(n) ? "—" : `${Math.round(n)} bps`);
export const mult = (n: number | null | undefined) => (n == null || !isFinite(n) ? "—" : `${n.toFixed(2)}x`);
export const num = (n: number | null | undefined, d = 0) => (n == null || !isFinite(n) ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d }));

export const STAGES = ["intake", "screening", "underwriting", "loi", "due_diligence", "ic_approved", "closed", "passed"] as const;
export const STAGE_LABEL: Record<string, string> = {
  intake: "Intake", screening: "Screening", underwriting: "Underwriting", loi: "LOI",
  due_diligence: "Due Diligence", ic_approved: "IC Approved", closed: "Closed", passed: "Passed",
};
export const STRATEGIES = ["value_add", "ground_up_dev", "core_plus", "opportunistic"] as const;
export const STRATEGY_LABEL: Record<string, string> = {
  value_add: "Value-Add", ground_up_dev: "Ground-Up Dev", core_plus: "Core-Plus", opportunistic: "Opportunistic",
};
export const ASSETS = ["multifamily", "mixeduse", "industrial", "retail", "btr_sfr", "land_dev"] as const;
export const ASSET_LABEL: Record<string, string> = {
  multifamily: "Multifamily", mixeduse: "Mixed-Use", industrial: "Industrial", retail: "Retail", btr_sfr: "BTR / SFR", land_dev: "Land Dev",
};
export const verdictTone = (v: string) =>
  v === "STRONG ADVANTAGE" ? "gain" : v === "NEGOTIATE" ? "warn" : "signal";
