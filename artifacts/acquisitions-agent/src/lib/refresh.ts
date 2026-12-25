import type { QueryClient } from "@tanstack/react-query";
import {
  getGetAnalystHistoryQueryKey,
  getGetDealQueryKey,
  getReadCommitteeQueryKey,
  getListDealsQueryKey,
  getGetPortfolioSummaryQueryKey,
  getGetLearningQueryKey,
  getExportIcMemoQueryKey,
} from "@workspace/api-client-react";
export function refreshDeal(
  client: QueryClient,
  id: string,
  executionSaved = false,
) {
  return Promise.all(
    [
      getGetAnalystHistoryQueryKey(id),
      getGetDealQueryKey(id),
      getReadCommitteeQueryKey(id),
      getListDealsQueryKey(),
      getGetPortfolioSummaryQueryKey(),
      getGetLearningQueryKey(),
      getExportIcMemoQueryKey(id),
      ...(executionSaved ? [] : [["execution", id]]),
      ["stress-v1"],
      ["risk"],
    ].map((queryKey) => client.invalidateQueries({ queryKey })),
  );
}
// Portfolio edits can also change exposure checks on other files. Mark those
// stale for the next navigation without waking every inactive view.
export function markPortfolioChanged(client: QueryClient) {
  void client.invalidateQueries({
    refetchType: "none",
    predicate: ({ queryKey: [key] }) =>
      typeof key === "string" &&
      (/^\/api\/(deals|committee|learning|portfolio)(\/|$)/.test(key) ||
        ["execution", "stress-v1", "risk"].includes(key)),
  });
}
