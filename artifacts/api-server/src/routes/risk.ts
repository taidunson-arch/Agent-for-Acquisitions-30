import {inFirm,owned,principal} from '../lib/access';
import { Router } from "express";
import { db, buyBoxesTable, dealsTable } from "@workspace/db";
import { inArray } from "drizzle-orm";
import { SimulateRiskBody, SimulateRiskResponse } from "@workspace/api-zod";
import { resolveBuyBox } from "./buyBox";
import { simulate } from "../lib/risk/simulation";
const router = Router();
let running = 0;
router.post("/portfolio/risk", async (req, res): Promise<void> => {
  const parsed = SimulateRiskBody.safeParse(req.body);
  if (
    !parsed.success ||
    new Set(parsed.data.ids).size !== parsed.data.ids.length
  ) {
    res
      .status(400)
      .json({
        error: "Select 1–20 different deals and check scenario limits.",
      });
    return;
  }
  if (running >= 3) {
    res
      .status(429)
      .json({ error: "Simulation capacity reached. Try again shortly." });
    return;
  }
  running++;
  try {
    const s = parsed.data;
    const [rows, boxes] = await Promise.all([
      db.select().from(dealsTable).where(inFirm(dealsTable, inArray(dealsTable.id, s.ids))),
      db.select().from(buyBoxesTable).where(inFirm(buyBoxesTable)),
    ]);
    if (rows.length !== s.ids.length) {
      res
        .status(404)
        .json({
          error:
            "A selected deal is no longer available. Refresh the pipeline.",
        });
      return;
    }
    const pairs = await Promise.all(
      rows.map(async (deal) => ({
        deal,
        box: await resolveBuyBox(deal.buyBoxId, deal.strategy, boxes),
      })),
    );
    res.json(SimulateRiskResponse.parse(await simulate(pairs, s)));
  } finally {
    running--;
  }
});
export default router;
