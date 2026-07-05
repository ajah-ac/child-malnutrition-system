import { Router } from "express";
import express from "express";
import { ussd } from "../controllers/ussd.controller.js";

// No JWT here — the USSD gateway authenticates the caller by phone number
// (see ussd.controller.js). The gateway POSTs application/x-www-form-urlencoded,
// so parse that on this route only.
const router = Router();
router.post("/", express.urlencoded({ extended: false }), ussd);

export default router;
