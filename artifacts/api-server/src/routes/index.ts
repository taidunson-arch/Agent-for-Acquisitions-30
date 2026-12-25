import access,{authenticate} from "./access";
import { marketIntel } from "../lib/markets";
import { markets, type City } from "../lib/marketSources";
import { GetMarketIntelResponse } from "@workspace/api-zod";
import { Router, type IRouter } from "express";
import healthRouter from "./health";
import acquisitionsRouter from "./acquisitions";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authenticate,access);
router.get("/markets/:city", async (req, res) => {
  const city = req.params.city;
  if (!Object.hasOwn(markets, city)) {
    res.status(404).json({ error: "Unsupported market" });
    return;
  }
  res.json(GetMarketIntelResponse.parse(await marketIntel(city as City)));
});
router.use(acquisitionsRouter);

export default router;
