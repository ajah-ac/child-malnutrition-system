import { Router } from "express";
import { stats, trends, earlyWarning, followups } from "../controllers/dashboard.controller.js";
import { authenticate, authorize } from "../middleware/auth.js";

const router = Router();
router.get("/stats", authenticate, authorize("supervisor", "admin"), stats);
router.get("/trends", authenticate, authorize("supervisor", "admin"), trends);
router.get("/early-warning", authenticate, authorize("supervisor", "admin"), earlyWarning);
router.get("/followups", authenticate, authorize("supervisor", "admin"), followups);

export default router;
