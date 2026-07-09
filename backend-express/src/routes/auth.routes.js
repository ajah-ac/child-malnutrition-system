import { Router } from "express";
import { register, login, approveUser, listPending, getMe, updateProfile, changePassword } from "../controllers/auth.controller.js";
import { authenticate, authorize } from "../middleware/auth.js";

const router = Router();

router.post("/register", register);                       // public
router.post("/login", login);                             // public

// Self-service: any authenticated user manages their own account
router.get("/me", authenticate, getMe);
router.patch("/me", authenticate, updateProfile);
router.post("/me/password", authenticate, changePassword);

router.get("/pending", authenticate, authorize("supervisor", "admin"), listPending);
router.patch("/approve/:userId", authenticate, authorize("supervisor", "admin"), approveUser);

export default router;