import express from "express";
import { createQuintEssenceLead } from "../controllers/quintEssenceLeadController.js";

// Eldeco Quint Essence website
const router = express.Router();

router.post("/leads", createQuintEssenceLead);

export default router;
