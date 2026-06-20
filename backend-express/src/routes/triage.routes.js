import { Router } from "express";
import { intake, queue, markLeft } from "../controllers/triage.controller.js";
import { authenticate, authorize } from "../middleware/auth.js";

const router = Router();
router.post("/intake", authenticate, authorize("triage_clerk"), intake);
router.get("/queue", authenticate, authorize("triage_clerk", "health_worker"), queue);
router.patch("/left/:predictionId", authenticate, authorize("triage_clerk", "health_worker"), markLeft);

export default router;
