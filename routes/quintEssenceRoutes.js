import express from "express";
import { createQuintEssenceLead, sendQuintEssenceOtp } from "../controllers/quintEssenceLeadController.js";

// Eldeco Quint Essence website
const router = express.Router();

router.post("/otp", sendQuintEssenceOtp);
router.post("/leads", createQuintEssenceLead);

export default router;
