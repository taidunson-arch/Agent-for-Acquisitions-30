import type { BuyBoxRow } from "@workspace/db";
export async function resolveBuyBox(
  buyBoxId: string | null | undefined,
  strategy: string,
  allBuyBoxes: BuyBoxRow[],
): Promise<BuyBoxRow> {
  if (buyBoxId) {
    const found = allBuyBoxes.find((b) => b.id === buyBoxId);
    if (found) return found;
  }
  // Learning versions require explicit selection; never use them implicitly.
  allBuyBoxes = allBuyBoxes.filter((b) => !b.id.startsWith("policy-"));
  const byStrategy = allBuyBoxes.find((b) => b.strategy === strategy);
  if (byStrategy) return byStrategy;
  const def = allBuyBoxes.find((b) => b.isDefault);
  if (def) return def;
  return (
    allBuyBoxes[0] ?? {
      firm: "", id: "bb-fallback",
      name: "Default Institutional Buy Box",
      versionTag: "acq3-default-2026",
      strategy: "value_add",
      minLeveredIrrPct: 15,
      minEquityMultiple: 1.8,
      minDevSpreadBps: 125,
      minDscr: 1.25,
      maxLtcPct: 70,
      maxMarketConcentrationCount: 5,
      maxAssetTypeConcentrationCount: 8,
      strongAdvantageScore: 72,
      negotiateScore: 52,
      isDefault: true,
      updatedAt: new Date(0),
    }
  );
}
