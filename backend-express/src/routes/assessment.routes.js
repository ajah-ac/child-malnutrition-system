import { Router } from "express";
import { createAssessment, getAssessment, listMyCases, listCaseHistory, setOutcome } from "../controllers/assessment.controller.js";
import { authenticate, authorize } from "../middleware/auth.js";

const router = Router();

// Only health workers can create assessments
router.post("/", authenticate, authorize("health_worker"), createAssessment);
// Health workers and supervisors can read them
router.get("/mine", authenticate, authorize("health_worker"), listMyCases);
// Full assessment history for one child (case_id) — must precede "/:id"
router.get("/case/:caseId", authenticate, authorize("health_worker", "supervisor"), listCaseHistory);
router.get("/:id", authenticate, authorize("health_worker", "supervisor"), getAssessment);
// Health workers record a case outcome (recovery / discharge / reopen)
router.patch("/:id/outcome", authenticate, authorize("health_worker"), setOutcome);

export default router;
