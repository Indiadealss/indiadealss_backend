import { randomInt } from "crypto";
import FormSubmission from "../models/FormSubmission.js";
import { sendQuintEssenceLeadMail } from "../utils/quintEssenceLeadMail.js";
import { sendOtpText } from "../utils/otpHelper.js";
import { normalisePhone } from "./property150LeadController.js";

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Small in-memory limit per IP and per mobile: every OTP is a paid SMS.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const hits = new Map();
const tooMany = (key) => {
  const now = Date.now();
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v[v.length - 1] > WINDOW_MS) hits.delete(k);
  const list = (hits.get(key) || []).filter((t) => now - t < WINDOW_MS);
  list.push(now);
  hits.set(key, list);
  return list.length > MAX_PER_WINDOW;
};

// The mobile must be verified by OTP before a lead is saved.
const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_GAP_MS = 25 * 1000; // a little under the 30s countdown on the website
const MAX_TRIES = 5;
const otps = new Map(); // mobile -> { otp, expires, sentAt, tries }
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of otps) if (v.expires < now) otps.delete(k);
}, OTP_TTL_MS).unref();

// POST /api/quint-essence/otp (public)
export const sendQuintEssenceOtp = async (req, res) => {
  try {
    const b = req.body || {};
    if (str(b.website, 200)) return res.status(200).json({ success: true });

    const mobile = normalisePhone(b.phone);
    if (!mobile) return res.status(400).json({ success: false, message: "Please enter a valid 10-digit mobile number." });

    // Just sent and still valid (the visitor went back to edit the form): no second SMS
    const prev = otps.get(mobile);
    if (prev && Date.now() - prev.sentAt < RESEND_GAP_MS) return res.status(200).json({ success: true });

    const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.ip;
    if (tooMany(`ip:${ip}`) || tooMany(`mobile:${mobile}`)) return res.status(429).json({ success: false, message: "Too many requests. Please try again after 10 minutes." });

    const otp = String(randomInt(1000, 10000));
    await sendOtpText(mobile.replace(/\D/g, "").slice(-10), otp);
    otps.set(mobile, { otp, expires: Date.now() + OTP_TTL_MS, sentAt: Date.now(), tries: 0 });

    res.status(200).json({ success: true });
  } catch (err) {
    console.error("Quint Essence OTP error:", err.message);
    res.status(500).json({ success: false, message: "Could not send the OTP. Please try again." });
  }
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

    const entry = otps.get(mobile_no);
    if (!entry || entry.expires < Date.now()) return res.status(400).json({ success: false, message: "This OTP has expired. Please ask for a new one." });
    if (entry.otp !== str(b.otp, 10)) {
      entry.tries += 1;
      if (entry.tries >= MAX_TRIES) otps.delete(mobile_no);
      return res.status(400).json({ success: false, message: entry.tries >= MAX_TRIES ? "Too many wrong tries. Please ask for a new OTP." : "This OTP is not correct." });
    }
    otps.delete(mobile_no); // works once

    const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.ip;
    const extra = isEnquiry
      ? { type: "enquiry", requirement: str(b.requirement, 100), visitPlan: str(b.visitPlan, 100) }
      : { type: "brochure" };
    const lead = await FormSubmission.create({
      name, mobile_no, email, ip,
      message: isEnquiry ? str(b.message, 500) : "Brochure download",
      source: "eldeco-quint-essence",
      extra: { ...extra, mobileVerified: true },
    }).catch((err) => {
      otps.set(mobile_no, entry); // not saved, so the visitor can retry with the same OTP
      throw err;
    });

    // The lead is already saved, so the visitor does not wait for the mail and a mail failure loses nothing
    sendQuintEssenceLeadMail(lead).catch((err) => console.error("Mail error (quint essence lead):", err.message));

    res.status(201).json({ success: true });
  } catch (err) {
    console.error("Quint Essence lead error:", err.message);
    res.status(500).json({ success: false, message: "Could not send your details. Please try again." });
  }
};
