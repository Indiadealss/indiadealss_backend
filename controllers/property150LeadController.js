import Property150Lead, { LEAD_SOURCES } from "../models/Property150Lead.js";
import { sendLeadMail } from "../utils/property150LeadMail.js";
import { getLeadRecipients } from "./property150SiteController.js";

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Indian mobile: 10 digits starting 6-9, optionally with +91 / 91 / 0 in front
export function normalisePhone(v) {
  const d = String(v || "").replace(/\D/g, "");
  const ten = d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 11 && d.startsWith("0") ? d.slice(1) : d;
  return /^[6-9]\d{9}$/.test(ten) ? `+91 ${ten.slice(0, 5)} ${ten.slice(5)}` : null;
}

// Small in-memory limit per IP: enough to stop a form being spammed.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const hits = new Map();
export const resetLeadLimits = () => hits.clear();
function tooMany(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  return list.length > MAX_PER_WINDOW;
}

const clientIp = (req) => String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.ip || "";

// POST /api/property150/leads (public)
export const createLead = async (req, res) => {
  try {
    const b = req.body || {};
    // Honeypot: real visitors never see or fill the "website" field.
    if (str(b.website, 200)) return res.status(201).json({ ok: true });

    // "register" leads are made by the account sign-up, not by this form
    const source = LEAD_SOURCES.includes(b.source) && b.source !== "register" ? b.source : "enquiry";
    const name = str(b.name, 100);
    const email = str(b.email, 120).toLowerCase();
    const rawPhone = str(b.phone, 30);
    const phone = rawPhone ? normalisePhone(rawPhone) : "";

    if (email && !EMAIL_RE.test(email)) return res.status(400).json({ message: "Please enter a valid email address." });
    if (rawPhone && !phone) return res.status(400).json({ message: "Please enter a valid 10-digit mobile number." });
    if (source === "newsletter") {
      if (!email) return res.status(400).json({ message: "Please enter your email address." });
    } else {
      if (!name) return res.status(400).json({ message: "Please enter your name." });
      if (!phone) return res.status(400).json({ message: "Please enter your mobile number." });
    }

    const ip = clientIp(req);
    if (tooMany(ip)) return res.status(429).json({ message: "Too many requests. Please call us instead." });

    const lead = await Property150Lead.create({
      source,
      name,
      phone: phone || "",
      email,
      subject: str(b.subject, 150),
      message: str(b.message, 2000),
      project: str(b.project, 120),
      projectId: str(b.projectId, 60),
      page: str(b.page, 300),
      ip,
      userAgent: str(req.headers["user-agent"], 300),
    });

    try {
      await sendLeadMail(lead, await getLeadRecipients());
      lead.mailed = true;
    } catch (err) {
      lead.mailError = String(err?.message || err).slice(0, 300);
      console.error("Property150 lead mail failed:", lead.mailError);
    }
    await lead.save();

    res.status(201).json({ ok: true });
  } catch (err) {
    console.error("Property150 lead error:", err?.message || err);
    res.status(500).json({ message: "Could not send your request. Please call us." });
  }
};

// GET /api/property150/admin/leads (admin)
export const listLeads = async (req, res) => {
  try {
    const leads = await Property150Lead.find().sort({ createdAt: -1 }).limit(1000).select("-userAgent -__v").lean();
    res.json({ leads });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};
