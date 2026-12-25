import { Router } from "express";
import { createHash, randomUUID } from "node:crypto";
import { and, eq, desc } from "drizzle-orm";
import { analystNotes as notes, db } from "@workspace/db";
import {
  GetAnalystHistoryResponse,
  ReviewDealBody,
  ReviewDealResponse,
  type AnalystInput,
} from "@workspace/api-zod";
import { inFirm, owned } from "../lib/access";
import { review } from "../lib/analyst";
import { resolveEvidence } from "../lib/analyst/context";
import { failure } from "../lib/ai";
import { reserve } from "../lib/limits";
import type { SavedDeal } from "./acquisitions";

type Mode = AnalystInput["mode"];
function revisions(deal: SavedDeal) {
  const { report, ...inputs } = deal;
  const base = createHash("sha256").update(JSON.stringify(inputs));
  const memo = new Map<string, string>();
  return (mode: Mode) => {
    if (!memo.has(mode))
      memo.set(
        mode,
        base
          .copy()
          .update(JSON.stringify([mode, resolveEvidence(deal, mode)]))
          .digest("hex"),
      );
    return memo.get(mode)!;
  };
}
function expired(mode: string, at: Date) {
  return (
    ["debt", "market", "committee"].includes(mode) &&
    Date.now() - at.getTime() > 900000
  );
}
export function reviewRoutes(
  load: (id: string) => Promise<SavedDeal | null>,
  generate = review,
) {
  const router = Router();
  router.get("/deals/:id/review", async (req, res) => {
    const deal = await load(req.params.id);
    if (!deal) {
      res.status(404).json({ error: "Deal not found" });
      return;
    }
    const revision = revisions(deal);
    const rows = await db
      .select()
      .from(notes)
      .where(inFirm(notes, eq(notes.dealId, deal.id)))
      .orderBy(desc(notes.at));
    res.json(
      GetAnalystHistoryResponse.parse(
        rows.map((r) => ({
          ...r,
          stale:
            r.revision !== revision(r.mode as Mode) || expired(r.mode, r.at),
        })),
      ),
    );
  });
  router.post("/deals/:id/review", async (req, res) => {
    const input = ReviewDealBody.safeParse(req.body);
    if (!input.success) {
      res.status(400).json({ error: "Invalid review request" });
      return;
    }
    const deal = await load(req.params.id);
    if (!deal) {
      res.status(404).json({ error: "Deal not found" });
      return;
    }
    const mode = input.data.mode,
      focus = input.data.question?.trim() ?? "",
      revision = revisions(deal)(mode);
    const stream = req.get("Accept") === "application/x-ndjson";
    if (stream)
      res.set({
        "Cache-Control": "no-store",
        "X-Accel-Buffering": "no",
        "Content-Type": "application/x-ndjson",
      });
    const send = (data: unknown) => {
      if (stream && !res.destroyed) res.write(JSON.stringify(data) + "\n");
    };
    const finish = (report: unknown) => {
      if (stream) {
        send({ report });
        res.end();
      } else res.json(report);
    };
    const cached = async () => {
      const [hit] = await db
        .select()
        .from(notes)
        .where(
          inFirm(
            notes,
            and(
              eq(notes.dealId, deal.id),
              eq(notes.mode, mode),
              eq(notes.focus, focus),
              eq(notes.revision, revision),
            ),
          ),
        )
        .orderBy(desc(notes.at))
        .limit(1);
      return hit && !expired(mode, hit.at)
        ? ReviewDealResponse.parse(hit.report)
        : null;
    };
    if (!input.data.refresh) {
      const hit = await cached();
      if (hit) {
        finish(hit);
        return;
      }
    }
    const release = await reserve(
      "review",
      createHash("sha256")
        .update(JSON.stringify([deal.id, mode, revision, focus]))
        .digest("hex"),
    );
    if (!release) {
      res.status(429).json({
        error:
          "Review in progress or quota reached. Check saved notes before retrying.",
      });
      return;
    }
    try {
      if (!input.data.refresh) {
        const hit = await cached();
        if (hit) {
          finish(hit);
          return;
        }
      }
      const report = await generate(deal, input.data, (step) => send({ step }));
      await db.insert(notes).values(
        owned({
          id: randomUUID(),
          dealId: deal.id,
          mode,
          focus,
          revision,
          report,
        }),
      );
      finish(report);
    } catch (err) {
      const kind = failure(err);
      req.log?.warn({ kind, mode }, "Analyst unavailable");
      const error =
        kind === "timeout"
          ? "Review timed out."
          : kind === "unsupported"
            ? "No findings had valid citations."
            : "Could not complete a cited review.";
      res.locals.reviewFailure = kind === "timeout" ? 504 : 502;
      if (res.headersSent) {
        send({ error });
        res.end();
      } else res.status(kind === "timeout" ? 504 : 502).json({ error });
    } finally {
      await release();
    }
  });
  return router;
}
