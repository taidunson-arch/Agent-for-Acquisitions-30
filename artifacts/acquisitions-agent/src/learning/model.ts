import type {
  LearningReport,
  LearningDeal,
  ActualYear,
  EvidenceRecord,
  DecisionRecord,
} from "@workspace/api-client-react";
export const noi = (a: ActualYear) => a.income - a.expenses - a.reserves;
export function accuracy(deals: LearningDeal[]) {
  return deals.flatMap((d) =>
    d.actuals.flatMap((a) => {
      const b = d.baseline.find((x) => x.year === a.year);
      if (!b) return [];
      return [
        {
          d,
          year: a.year,
          actual: noi(a),
          expected: b.noi,
          metrics: [
            [b.egi, a.income],
            [b.opex, a.expenses],
            [b.capexReserves, a.reserves],
            [b.noi, noi(a)],
            [b.debtService, a.service],
            [b.cashFlowBeforeTax, noi(a) - a.service],
          ],
        },
      ];
    }),
  );
}
export function errors(pairs: number[][]) {
  const denominator = pairs.reduce((s, [x]) => s + Math.abs(x), 0);
  if (!denominator) return null;
  const signed =
    (100 * pairs.reduce((s, [x, y]) => s + y - x, 0)) / denominator;
  const absolute =
    (100 * pairs.reduce((s, [x, y]) => s + Math.abs(y - x), 0)) / denominator;
  return {
    signed,
    absolute,
    over: pairs.filter(([x, y]) => y < x).length,
    under: pairs.filter(([x, y]) => y > x).length,
  };
}
export function brokerScores(records: EvidenceRecord[]) {
  const seen = new Set<string>();
  const groups = new Map<string, EvidenceRecord[]>();
  for (const x of [...records].sort((a, b) => b.at.localeCompare(a.at))) {
    const key = x.broker.trim().toLowerCase();
    const item = JSON.stringify([key, x.dealId, x.metric]);
    if (seen.has(item)) continue;
    seen.add(item);
    groups.set(key, [...(groups.get(key) ?? []), x]);
  }
  return [...groups.values()].map((rows) => {
    const n = new Set(rows.map((x) => x.dealId)).size;
    const error =
      (rows.reduce((s, x) => s + Math.abs(x.claim / x.verified - 1), 0) * 100) /
      rows.length;
    return {
      name: rows[0].broker,
      n,
      count: rows.length,
      error,
      score: n >= 3 ? Math.max(0, Math.round(100 - error)) : null,
    };
  });
}
export function replay(report: LearningReport, until: string) {
  return report.decisions
    .filter((d) => d.at <= until)
    .map((d) => {
      // Never attach an observation recorded before the decision, or use a subsequent revision past the cutoff.
      const latest = report.outcomes
        .filter((x) => x.dealId === d.dealId && x.at > d.at && x.at <= until)
        .sort((a, b) => b.at.localeCompare(a.at))[0];
      const a = d.knownActuals
        ? undefined
        : latest?.actuals.find((x) => x.year === 1);
      return {
        d,
        actual: a ? noi(a) : null,
        asOf: latest?.at,
        meets: a ? noi(a) >= d.noi : null,
      };
    });
}
export function guidance(deals: LearningDeal[], boxId: string, dscr: number) {
  const rows = accuracy(deals.filter((x) => x.boxId === boxId));
  const count = new Set(rows.map((x) => x.d.id)).size;
  const e = errors(rows.map((r) => [r.expected, r.actual]));
  if (count < 3 || !e)
    return {
      note: `${count} of 3 required properties with outcomes. Keep the current rules until more observations are available.`,
      dscr,
    };
  if (e.signed >= -5 || e.over <= rows.length / 2)
    return {
      note: `NOI bias ${e.signed.toFixed(1)}%. No consistent shortfall above 5%; retain the existing floor.`,
      dscr,
    };
  const next = Math.min(
    5,
    Math.ceil((100 * dscr) / (1 - Math.min(0.2, -e.signed / 100))) / 100,
  );
  return {
    note: `NOI fell short in ${e.over} of ${rows.length} property-years (${e.signed.toFixed(1)}% weighted bias). Consider ${next.toFixed(2)}× DSCR to cushion this shortfall. Buffer capped at 20% NOI erosion.`,
    dscr: next,
  };
}
export const date = (s: string) => new Date(s).toLocaleString();
export const panel = "panel p-4 space-y-3 text-sm";
export type ReviewProps = { data: LearningReport; deal: LearningDeal };
