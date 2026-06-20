import { Router } from "express";
import {
  listDistricts, createDistrict,
  listFacilities, createFacility,
  listUsers, createPrivilegedUser, setUserStatus,
} from "../controllers/admin.controller.js";
import { authenticate, authorize } from "../middleware/auth.js";

const router = Router();
// All admin routes require admin role
router.use(authenticate, authorize("admin"));

router.get("/districts", listDistricts);
router.post("/districts", createDistrict);
router.get("/facilities", listFacilities);
router.post("/facilities", createFacility);
router.get("/users", listUsers);
router.post("/users", createPrivilegedUser);
router.patch("/users/:userId/status", setUserStatus);

export default router;
