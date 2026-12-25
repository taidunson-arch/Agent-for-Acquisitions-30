import type { CommitteeEvent, CommitteeCase } from "@workspace/api-zod";
import { createHash } from "node:crypto";
export const version = "ACQ 4.0 · DCF 12.0";
export function fingerprint(file: Omit<CommitteeCase, "revision">) {
  const { deal, ...rest } = file;
  const { stage, report, ...inputs } = deal;
  const { generatedAt, portfolioChecks, ...results } = report;
  // JSONB does not preserve key order. Exclude live exposure; binding policy failures remain in blocks.
  const canonical = JSON.stringify({ ...rest, inputs, results }, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
  return createHash("sha256").update(canonical).digest("hex");
}
export function allowed(
  events: CommitteeEvent[],
  revision: string,
  actor: string,
  role: string,
  blocked: boolean,
) {
  if (!actor) return [];
  const last = events[0];
  if (!last || last.revision !== revision || last.action === "return")
    return role === "analyst" ? ["submit"] : [];
  if (last.action === "submit" && role === "reviewer" && last.actor !== actor)
    return blocked ? ["return"] : ["review", "return"];
  if (
    last.action === "review" &&
    role === "approver" &&
    events[1]?.action === "submit" &&
    events[1].revision === revision &&
    !events.slice(0, 2).some((e) => e.actor === actor)
  )
    return blocked ? ["return"] : ["approve", "return"];
  return [];
}
