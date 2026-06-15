import { Router } from "express";
import { register, login, approveUser, listPending } from "../controllers/auth.controller.js";
import { authenticate, authorize } from "../middleware/auth.js";

const router = Router();

router.post("/register", register);                       // public
router.post("/login", login);                             // public

router.get("/pending", authenticate, authorize("supervisor", "admin"), listPending);
router.patch("/approve/:userId", authenticate, authorize("supervisor", "admin"), approveUser);

export default router;