import { Router, type IRouter } from "express";
import healthRouter from "./health";
import acquisitionsRouter from "./acquisitions";

const router: IRouter = Router();

router.use(healthRouter);
router.use(acquisitionsRouter);

export default router;
