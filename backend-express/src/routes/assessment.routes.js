import { Router } from "express";
import { createAssessment, getAssessment, listMyCases } from "../controllers/assessment.controller.js";
import { authenticate, authorize } from "../middleware/auth.js";

const router = Router();

// Only health workers can create assessments
router.post("/", authenticate, authorize("health_worker"), createAssessment);
// Health workers and supervisors can read them
router.get("/mine", authenticate, authorize("health_worker"), listMyCases);
router.get("/:id", authenticate, authorize("health_worker", "supervisor"), getAssessment);

export default router;
