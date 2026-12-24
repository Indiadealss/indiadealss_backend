import mongoose from "mongoose";
import Lead from "../models/Lead.js";
import Property from "../models/Property.js";
import notificationsMaping from "../models/Notifications.js";
import { sendOtpText } from "../utils/otpHelper.js";
import { addWebsiteLeadToCrm } from "../utils/crmLeads.js";
import { sendEnquiryMail } from "../utils/sendMail.js";

// Pop-up enquiry form (property, listing and project pages).
// Name + mobile are required and the mobile must be verified by OTP before the lead is saved.
// This OTP is separate from the login OTP, so verifying it never logs anyone in.

const OTP_TTL_MS = 10 * 60 * 1000; // an OTP is valid for 10 minutes
const RESEND_GAP_MS = 30 * 1000;   // at most one OTP per number every 30 seconds
const MAX_TRIES = 5;               // wrong guesses before the OTP is thrown away

const otps = new Map(); // mobile10 -> { otp, expires, sentAt, tries }

const mobile10 = (m) => String(m || "").replace(/\D/g, "").slice(-10);
const validMobile = (m) => /^[6-9]\d{9}$/.test(m);
const clean = (v, max = 500) => String(v ?? "").trim().slice(0, max);

// drop expired OTPs now and then so the map can't grow forever
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of otps) if (v.expires < now) otps.delete(k);
}, 15 * 60 * 1000).unref();

export const sendEnquiryOtp = async (req, res) => {
  try {
    const mobile = mobile10(req.body?.mobile);
    if (!validMobile(mobile)) {
      return res.status(400).json({ success: false, message: "Enter a valid 10 digit mobile number" });
    }

    const prev = otps.get(mobile);
    if (prev && Date.now() - prev.sentAt < RESEND_GAP_MS) {
      const wait = Math.ceil((RESEND_GAP_MS - (Date.now() - prev.sentAt)) / 1000);
      return res.status(429).json({ success: false, message: `Please wait ${wait}s before asking for a new OTP` });
    }

    const otp = Math.floor(1000 + Math.random() * 9000);
    await sendOtpText(mobile, otp);
    otps.set(mobile, { otp: String(otp), expires: Date.now() + OTP_TTL_MS, sentAt: Date.now(), tries: 0 });

    res.status(200).json({ success: true, message: "OTP sent" });
  } catch (err) {
    console.error("sendEnquiryOtp error:", err.message);
    res.status(500).json({ success: false, message: "Could not send OTP, please try again" });
  }
};

export const submitEnquiry = async (req, res) => {
  try {
    const Name = clean(req.body?.Name, 100);
    const mobile = mobile10(req.body?.PhoneNumber);
    const email = clean(req.body?.email, 150);
    const Requirements = clean(req.body?.Requirements, 1000);
    const otp = clean(req.body?.otp, 10);
    const page = clean(req.body?.page, 300);
    const propertyId = req.body?.property_id;

    if (!Name) return res.status(400).json({ success: false, message: "Name is required" });
    if (!validMobile(mobile)) return res.status(400).json({ success: false, message: "Enter a valid 10 digit mobile number" });
    if (email && !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ success: false, message: "Enter a valid email" });

    // ── OTP check ──
    const entry = otps.get(mobile);
    if (!entry || entry.expires < Date.now()) {
      otps.delete(mobile);
      return res.status(400).json({ success: false, message: "OTP expired, please request a new one" });
    }
    if (entry.otp !== otp) {
      entry.tries += 1;
      if (entry.tries >= MAX_TRIES) otps.delete(mobile);
      return res.status(400).json({ success: false, message: entry.tries >= MAX_TRIES ? "Too many wrong tries, please request a new OTP" : "Invalid OTP" });
    }
    otps.delete(mobile);

    // ── the property / project the enquiry is about (none on listing pages) ──
    const property = propertyId && mongoose.isValidObjectId(propertyId)
      ? await Property.findById(propertyId).select("owner projectname spid npxid location")
      : null;
    const loc = Array.isArray(property?.location) ? property.location[0] : property?.location;

    const userId = req.body?.user_id;
    const lead = await Lead.create({
      user_id: mongoose.isValidObjectId(userId) ? userId : undefined,
      property_id: property?._id,
      projectOwner: property?.owner ? String(property.owner) : "website",
      leadIdentity: `USER_${mobile}`,
      Name,
      PhoneNumber: mobile,
      email,
      Requirements: Requirements || "N/A",
      message: Requirements,
      projectname: property?.projectname || "",
      spid: property?.spid || "",
      npxid: property?.npxid || "",
      source: "popup-enquiry",
      page,
    });

    // every website enquiry also goes to the IndiaDeals CRM
    await addWebsiteLeadToCrm({
      name: Name, phone: mobile, email, project: property?.projectname, message: Requirements,
      city: loc?.City, address: loc?.Address, websiteLeadId: lead._id,
      page: property?.npxid ? `npxid ${property.npxid}` : property?.spid ? `spid ${property.spid}` : page,
    });

    // mail to indiadealsgroup@gmail.com; a mail failure must not lose the lead
    try {
      await sendEnquiryMail({ Name, PhoneNumber: mobile, email, Requirements, projectname: property?.projectname, page });
    } catch (mailErr) {
      console.error("❌ Enquiry mail failed:", mailErr.message);
    }

    if (property?.owner) {
      notificationsMaping.create({
        recipient: property.owner,
        name: `New enquiry from ${Name}${property.projectname ? ` for ${property.projectname}` : ""}`,
        id: lead._id,
        model: "Lead",
        status: "unread",
      }).catch((e) => console.error("enquiry notification error:", e.message));
    }

    res.status(201).json({ success: true, message: "Thank you! Our team will contact you shortly." });
  } catch (err) {
    console.error("submitEnquiry error:", err.message);
    res.status(500).json({ success: false, message: "Could not submit enquiry, please try again" });
  }
};
