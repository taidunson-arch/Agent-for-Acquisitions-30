import type { RiskOutcomes } from "@workspace/api-zod";
export const TRIALS = 10000;
// Separate labeled streams keep a deal's draws invariant to portfolio composition.
function normals(seed: number, label: string) {
  let state = seed;
  for (const c of label) state = Math.imul(state ^ c.charCodeAt(0), 16777619);
  function uniform() {
    state = (state + 0x6d2b79f5) | 0;
    let z = Math.imul(state ^ (state >>> 15), 1 | state);
    z ^= z + Math.imul(z ^ (z >>> 7), 61 | z);
    return (((z ^ (z >>> 14)) >>> 0) + 0.5) / 4294967296;
  }
  return () =>
    Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
}
export function factors(seed: number, market: string, id: string) {
  const macro = normals(seed, "macro"),
    local = normals(seed, "market:" + market),
    own = normals(seed, "deal:" + id);
  return () => {
    const cycle = macro(),
      area = local(),
      stress = 0.5 * cycle + 0.6 * area + Math.sqrt(0.39) * own();
    const rate = 0.8 * cycle + 0.6 * macro();
    return {
      rent: -0.8 * stress + 0.6 * own(),
      vacancy: 0.8 * stress + 0.6 * own(),
      expenses: 0.6 * stress + 0.8 * own(),
      rate,
      exit: 0.6 * stress + 0.5 * rate + Math.sqrt(0.15) * own(),
    };
  };
}
export function percentiles(a: number[]) {
  a.sort((x, y) => x - y);
  return a.length
    ? [0.05, 0.25, 0.5, 0.75, 0.95].map((q) => a[Math.ceil(a.length * q) - 1])
    : [];
}
// Only display an IRR where the periodic series has one sign change and a bracketed root.
export function irr(cf: Float64Array, periods: number) {
  let positive = false;
  for (const v of cf) {
    if (v > 0) positive = true;
    else if (v < 0 && positive) return null;
  }
  if (!positive) return null;
  function pv(factor: number) {
    let s = 0;
    for (let i = cf.length - 1; i >= 0; i--) s = s * factor + cf[i];
    return s;
  }
  let low = 0,
    high = Math.pow(10000, 1 / periods);
  if (pv(high) < 0) return null;
  for (let i = 0; i < 38; i++) {
    const f = (low + high) / 2;
    if (pv(f) > 0) high = f;
    else low = f;
  }
  const value = 100 * (Math.pow(2 / (low + high), periods) - 1);
  return Number.isFinite(value) ? value : null;
}
export class Distribution {
  profits: number[] = [];
  returns: number[] = [];
  npvs: number[] = [];
  losses = 0;
  hits = 0;
  breaches = 0;
  passes = 0;
  downside = 0;
  add(cf: Float64Array, frequency: number, df: number, breach: boolean) {
    let profit = 0,
      npv = 0;
    for (let i = cf.length - 1; i >= 0; i--) {
      profit += cf[i];
      npv = npv * df + cf[i];
    }
    if (profit < 0) {
      this.losses++;
      this.downside -= profit;
    }
    if (npv >= 0) this.hits++;
    if (breach) this.breaches++;
    if (!breach && npv >= 0 && profit >= 0) this.passes++;
    this.profits.push(profit);
    this.npvs.push(npv);
    const rate = irr(cf, frequency);
    if (rate !== null) this.returns.push(rate);
  }
  result(equity: number): RiskOutcomes {
    const n = this.profits.length,
      profit = percentiles(this.profits),
      tail = Math.ceil(n * 0.05);
    return {
      equity,
      profit,
      npv: percentiles(this.npvs),
      irr: percentiles(this.returns),
      missingIrr: n - this.returns.length,
      loss: (100 * this.losses) / n,
      hit: (100 * this.hits) / n,
      breach: (100 * this.breaches) / n,
      joint: (100 * this.passes) / n,
      meanLoss: this.downside / n,
      tailLoss:
        this.profits.slice(0, tail).reduce((s, x) => s + Math.max(0, -x), 0) /
        tail,
    };
  }
}
