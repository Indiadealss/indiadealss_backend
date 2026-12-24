import express from "express";
import { createPrestigeLead, sendPrestigeOtp } from "../controllers/prestigeLeadController.js";

// Prestige Group Sector 150 Noida website
const router = express.Router();

router.post("/otp", sendPrestigeOtp);
router.post("/leads", createPrestigeLead);

export default router;
