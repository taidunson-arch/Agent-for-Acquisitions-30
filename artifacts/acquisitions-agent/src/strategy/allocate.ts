import type {
  StrategyCandidate as Row,
  MarketIntel,
  PortfolioScenario,
} from "@workspace/api-client-react";
import { marketKey, cities } from "../lib/market";
import { usd, mult, pct } from "../lib/fmt";
export const defaults = {
  budget: 30000000,
  limit: 60,
  rate: 100,
  rent: 5,
  delay: 2,
  exit: 50,
  discount: 0,
  jobs: 1,
  growth: 1,
  population: 1,
  supply: 10,
};
export type Policy = typeof defaults;
export function scenario(p: Policy): PortfolioScenario {
  return {
    rate: p.rate,
    rent: p.rent,
    delay: p.delay,
    exit: p.exit,
    discount: p.discount,
  };
}
export function rank(key: string, data: MarketIntel | undefined, p: Policy) {
  const indicators = ["jobs", "rent", "population", "permits"].map((k) =>
    data?.indicators.find((s) => s.key === k),
  );
  const changes = indicators.map((i) =>
    i && !i.stale && i.prior ? (100 * (i.value - i.prior)) / i.prior : null,
  );
  const thresholds = [p.jobs, p.growth, p.population, p.supply];
  const score = changes.includes(null)
    ? null
    : changes.reduce<number>(
        (n, x, i) =>
          n + ((i === 3 ? x! <= thresholds[i] : x! >= thresholds[i]) ? 25 : 0),
        0,
      );
  return {
    key,
    name: cities[key as keyof typeof cities],
    changes,
    score,
    dates: indicators.map((i) => i?.date ?? "—"),
  };
}
export type Rank = ReturnType<typeof rank>;
export const capital = (r: Row) =>
  Math.max(r.base.equity + r.base.reserve, r.stress.equity + r.stress.reserve);
const area = (r: Row) => marketKey(r.market) ?? r.market.trim().toLowerCase();
export const sum = (rows: Row[], f: (r: Row) => number) =>
  rows.reduce((n, r) => n + f(r), 0);
export function fit(row: Row, selected: Row[], held: Row[], p: Policy) {
  if (sum(selected, capital) + capital(row) > p.budget) return "Equity budget";
  const local = selected.filter((r) => area(r) === area(row));
  if ((sum(local, capital) + capital(row)) * 100 > p.budget * p.limit)
    return "Market budget cap";
  const combined = [...held, ...selected, row];
  const market = combined.filter((r) => area(r) === area(row)),
    asset = combined.filter((r) => r.asset === row.asset);
  if (market.some((r) => market.length > r.marketLimit))
    return "Market count limit";
  if (asset.some((r) => asset.length > r.assetLimit))
    return "Asset count limit";
  return "";
}
export const value = (r: Row) => 0.75 * r.base.npv + 0.25 * r.stress.npv;
export function allocate(rows: Row[], p: Policy, markets: Rank[]) {
  const held = rows.filter((r) => r.stage === "closed");
  const ranked = rows
    .filter((r) => !["closed", "passed"].includes(r.stage))
    .map((r) => {
      const local = markets.find((m) => m.key === marketKey(r.market));
      const priceFit = r.price > 0 ? Math.min(1, r.ceiling / r.price) : 0;
      const resilient = r.stress.debt
        ? Math.min(1, Math.max(0, r.stress.dscr / Math.max(0.01, r.coverage)))
        : 1;
      const score = Math.round(
        40 * priceFit +
          25 * resilient +
          15 * Math.min(1, Math.max(0, r.stress.multiple - 1)) +
          0.2 * (local?.score ?? 0),
      );
      const issues = [];
      if (r.price > r.ceiling || r.price <= 0)
        issues.push(
          `${r.binding || "Bid limit"}: ceiling ${usd(r.ceiling, false)}`,
        );
      if (r.stress.debt > 0 && r.stress.dscr < 1)
        issues.push(`Stress coverage ${mult(r.stress.dscr)} below 1x`);
      if (r.stress.multiple < 1) issues.push("Capital loss under stress");
      if (r.flags) issues.push(`${r.flags} flagged diligence item(s)`);
      if (value(r) <= 0) issues.push("Nonpositive weighted NPV");
      const cap = fit(r, [], held, p);
      if (cap) issues.push(cap);
      return { r, score, issues, local };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        value(b.r) - value(a.r) ||
        a.r.id.localeCompare(b.r.id),
    );
  const eligible = ranked
    .filter((x) => !x.issues.length)
    .map((x) => x.r)
    .sort((a, b) => value(b) / capital(b) - value(a) / capital(a));
  let best: Row[] = [],
    bestValue = 0;
  const exact = eligible.length <= 16;
  function solve(i: number, chosen: Row[], v: number) {
    if (v > bestValue) {
      bestValue = v;
      best = chosen;
    }
    if (i === eligible.length) return;
    const next = eligible[i];
    if (!fit(next, chosen, held, p))
      solve(i + 1, [...chosen, next], v + value(next));
    solve(i + 1, chosen, v);
  }
  if (exact) solve(0, [], 0);
  else for (const r of eligible) if (!fit(r, best, held, p)) best.push(r);
  const decisions = ranked.map((x) => {
    const { r, issues, local } = x;
    const selected = best.includes(r);
    const action = selected
      ? "Advance"
      : !r.ceiling || r.stress.multiple < 1
        ? "Pass"
        : r.price > r.ceiling
          ? "Reprice"
          : "Hold";
    const reason = selected
      ? `Clears allocation screens · ${usd(value(r), false)} weighted NPV${r.stress.npv < 0 ? " · Downside misses IRR hurdle" : ""}${r.stress.debt && r.stress.dscr < r.coverage ? " · Downside below buy-box coverage target" : ""}`
      : issues.join(" · ") ||
        fit(r, best, held, p) ||
        "Higher-value mix selected";
    return {
      ...x,
      action,
      reason:
        reason + (local?.score == null ? " · No complete market score" : ""),
    };
  });
  return {
    best,
    held,
    decisions,
    exact,
    used: sum(best, capital),
    weighted: sum(best, value),
  };
}
export function brief(
  result: ReturnType<typeof allocate>,
  markets: Rank[],
  p: Policy,
) {
  return [
    "ACQ / 4.0 — Investment committee · " + new Date().toLocaleString(),
    `New equity budget ${usd(p.budget, false)} · market cap ${p.limit}% of budget · discount ${p.discount}%`,
    `Stress: loan +${p.rate} bps, rents −${p.rent}%, delay ${p.delay} mo, exit +${p.exit} bps. Annual delay = lost year-one EGI; detailed = extended downtime.`,
    `Reserve ${usd(result.used, false)} including deficits. Unallocated ${usd(p.budget - result.used, false)}. Weighted NPV ${usd(result.weighted, false)} (75% base / 25% stress at each hurdle).`,
    result.best.length
      ? "Advance for diligence only: " +
        result.best.map((r) => r.name).join(", ")
      : "Hold cash. No qualifying allocation.",
    result.exact
      ? "Exact subset search"
      : "Heuristic by weighted NPV per dollar",
    `Existing holdings: ${result.held.map((r) => r.name).join(", ") || "None"}`,
    "",
    ...result.decisions.map(
      ({ r, action, reason, score }) =>
        `${action} · ${r.name} · ${r.market} · ${score}/100\n${reason}\n${r.box} · hurdle ${pct(r.hurdle)} · test price ${usd(r.price, false)} · ceiling ${usd(r.ceiling, false)} · funding ${usd(capital(r), false)}\nBase → stress: IRR ${pct(r.base.irr)} → ${pct(r.stress.irr)}, equity multiple ${mult(r.base.multiple)} → ${mult(r.stress.multiple)}, NPV ${usd(r.base.npv, false)} → ${usd(r.stress.npv, false)}\n`,
    ),
    `Market screens: jobs ≥${p.jobs}%, rent ≥${p.growth}%, population ≥${p.population}%, permits ≤${p.supply}% YoY`,
    ...markets.map(
      (m) =>
        `${m.name} · ${m.score ?? "Incomplete"} · ${m.changes.map((x, i) => pct(x) + " (" + m.dates[i] + ")").join(" / ")}`,
    ),
    "Sources: FRED and Zillow Research. Scenarios, not forecasts. No authorization to transact.",
  ].join("\n");
}
