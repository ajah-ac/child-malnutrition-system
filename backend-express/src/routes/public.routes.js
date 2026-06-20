import { Router } from "express";
import { publicFacilities } from "../controllers/public.controller.js";

// No auth — these endpoints are intentionally public for the signup form.
const router = Router();
router.get("/facilities", publicFacilities);

export default router;
