import FormSubmission from "../models/FormSubmission.js";
import { sendQuintEssenceLeadMail } from "../utils/quintEssenceLeadMail.js";
import { normalisePhone } from "./property150LeadController.js";

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Small in-memory limit per IP: enough to stop the form being spammed.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const hits = new Map();
const tooMany = (ip) => {
  const now = Date.now();
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v[v.length - 1] > WINDOW_MS) hits.delete(k);
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  list.push(now);
  hits.set(ip, list);
  return list.length > MAX_PER_WINDOW;
};

// POST /api/quint-essence/leads (public)
// Enquiry form (type: "enquiry", email optional) and brochure form on the Eldeco Quint Essence website: saved in the website_forms database, then mailed.
export const createQuintEssenceLead = async (req, res) => {
  try {
    const b = req.body || {};
    // Honeypot: real visitors never see or fill the "website" field.
    if (str(b.website, 200)) return res.status(201).json({ success: true });

    const name = str(b.name, 100);
    const mobile_no = normalisePhone(b.phone);
    const email = str(b.email, 150);
    const isEnquiry = b.type === "enquiry";
    if (!name) return res.status(400).json({ success: false, message: "Please enter your name." });
    if (!mobile_no) return res.status(400).json({ success: false, message: "Please enter a valid 10-digit mobile number." });
    if (!(isEnquiry && !email) && !EMAIL_RE.test(email)) return res.status(400).json({ success: false, message: "Please enter a valid email address." });

    const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.ip;
    if (tooMany(ip)) return res.status(429).json({ success: false, message: "Too many requests. Please try again later." });

    const lead = await FormSubmission.create({
      name, mobile_no, email, ip,
      message: isEnquiry ? str(b.message, 500) : "Brochure download",
      source: "eldeco-quint-essence",
      extra: { type: isEnquiry ? "enquiry" : "brochure" },
    });

    // The lead is already saved, so the visitor does not wait for the mail and a mail failure loses nothing
    sendQuintEssenceLeadMail(lead).catch((err) => console.error("Mail error (quint essence lead):", err.message));

    res.status(201).json({ success: true });
  } catch (err) {
    console.error("Quint Essence lead error:", err.message);
    res.status(500).json({ success: false, message: "Could not send your details. Please try again." });
  }
};
