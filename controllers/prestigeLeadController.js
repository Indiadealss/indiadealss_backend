import { randomInt } from "crypto";
import FormSubmission from "../models/FormSubmission.js";
import { sendPrestigeLeadMail } from "../utils/prestigeLeadMail.js";
import { sendOtpText } from "../utils/otpHelper.js";
import { normalisePhone } from "./property150LeadController.js";

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VISIT_PLANS = ["Immediately", "Within 7 Days", "Within 30 Days"];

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

// The SMS account only reaches Indian numbers, so only those can be verified.
const indianMobile = (b) => ((str(b.countryCode, 5) || "91") === "91" ? normalisePhone(str(b.phone, 20)) : null);
const BAD_MOBILE = "Please enter a valid 10-digit Indian mobile number.";

// POST /api/prestige/otp (public)
// Body: { countryCode?, phone }
export const sendPrestigeOtp = async (req, res) => {
  try {
    const b = req.body || {};
    if (str(b.website, 200)) return res.status(200).json({ success: true });

    const mobile = indianMobile(b);
    if (!mobile) return res.status(400).json({ success: false, message: BAD_MOBILE });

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
    console.error("Prestige OTP error:", err.message);
    res.status(500).json({ success: false, message: "Could not send the OTP. Please try again." });
  }
};

// POST /api/prestige/leads (public)
// Body: { name, countryCode, phone, email?, otp, apartment?, visitPlan? }
// Saved in the website_forms database, then mailed.
export const createPrestigeLead = async (req, res) => {
  try {
    const b = req.body || {};
    // Honeypot: real visitors never see or fill the "website" field.
    if (str(b.website, 200)) return res.status(201).json({ success: true });

    const name = str(b.name, 100);
    const email = str(b.email, 150);
    const mobile_no = indianMobile(b);
    if (name.length < 3) return res.status(400).json({ success: false, message: "Please enter your full name." });
    if (!mobile_no) return res.status(400).json({ success: false, message: BAD_MOBILE });
    if (email && !EMAIL_RE.test(email)) return res.status(400).json({ success: false, message: "Please enter a valid email address." });

    const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.ip;

    const entry = otps.get(mobile_no);
    if (!entry || entry.expires < Date.now()) return res.status(400).json({ success: false, message: "This OTP has expired. Please ask for a new one." });
    if (entry.otp !== str(b.otp, 10)) {
      entry.tries += 1;
      if (entry.tries >= MAX_TRIES) otps.delete(mobile_no);
      return res.status(400).json({ success: false, message: entry.tries >= MAX_TRIES ? "Too many wrong tries. Please ask for a new OTP." : "This OTP is not correct." });
    }
    otps.delete(mobile_no); // works once

    const lead = await FormSubmission.create({
      name, mobile_no, email, ip,
      source: "prestige-sector-150",
      extra: {
        type: "enquiry",
        requirement: str(b.apartment, 100),
        visitPlan: VISIT_PLANS.includes(b.visitPlan) ? b.visitPlan : "",
        mobileVerified: true,
      },
    }).catch((err) => {
      otps.set(mobile_no, entry); // not saved, so the visitor can retry with the same OTP
      throw err;
    });

    // The lead is already saved, so the visitor does not wait for the mail and a mail failure loses nothing
    sendPrestigeLeadMail(lead).catch((err) => console.error("Mail error (prestige lead):", err.message));

    res.status(201).json({ success: true });
  } catch (err) {
    console.error("Prestige lead error:", err.message);
    res.status(500).json({ success: false, message: "Could not send your details. Please try again." });
  }
};
