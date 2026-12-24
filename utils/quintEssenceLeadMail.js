import nodemailer from "nodemailer";
import fs from "fs";
import tls from "tls";
import dotenv from "dotenv";
dotenv.config();

// Enquiry and brochure leads from the Eldeco Quint Essence website.
// Sent from PLOT_MAIL_USER (Gmail app password in PLOT_MAIL_PASS) to QUINT_ESSENCE_LEAD_TO.
const LEAD_TO = process.env.QUINT_ESSENCE_LEAD_TO || "indiadealsgroup@gmail.com";

// Optional extra CA for local machines where antivirus intercepts SMTP TLS.
const extraCa = process.env.SMTP_EXTRA_CA && fs.existsSync(process.env.SMTP_EXTRA_CA)
  ? { ca: [...tls.rootCertificates, fs.readFileSync(process.env.SMTP_EXTRA_CA, "utf8")] }
  : undefined;

export const quintEssenceTransporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 587,
  secure: false,
  auth: { user: process.env.PLOT_MAIL_USER, pass: process.env.PLOT_MAIL_PASS },
  tls: extraCa,
});

// Form values come from the public site, so escape them before putting them in HTML
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// OTP for visitors outside India, where the SMS account does not reach
export const sendQuintEssenceOtpMail = (to, otp) => {
  if (!process.env.PLOT_MAIL_USER || !process.env.PLOT_MAIL_PASS) throw new Error("PLOT_MAIL_USER / PLOT_MAIL_PASS not set");
  return quintEssenceTransporter.sendMail({
    from: `"IndiaDeals Group" <${process.env.PLOT_MAIL_USER}>`,
    to,
    subject: `${otp} is your verification OTP`,
    text: `Your verification OTP is ${otp}. It is valid for 10 minutes. Please do not share it with anyone.\n\n- Team IndiaDeals Group`,
  });
};

export const sendQuintEssenceLeadMail = async (lead) => {
  if (!process.env.PLOT_MAIL_USER || !process.env.PLOT_MAIL_PASS) throw new Error("PLOT_MAIL_USER / PLOT_MAIL_PASS not set");
  const isEnquiry = lead.extra?.type === "enquiry";
  const rows = [
    ["Request", isEnquiry ? "Enquiry" : "Brochure download"],
    ["Name", lead.name],
    ...(isEnquiry ? [["Requirement", lead.extra.requirement], ["Plans to visit", lead.extra.visitPlan]] : []),
    ["Mobile", lead.extra?.mobileVerified ? `${lead.mobile_no} (OTP verified)` : lead.mobile_no],
    ["Country", lead.extra?.country],
    ["Email", lead.extra?.emailVerified ? `${lead.email} (OTP verified)` : lead.email],
    ...(isEnquiry ? [["Message", lead.message]] : []),
    ["Time (IST)", new Date(lead.createdAt || Date.now()).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })],
  ];
  await quintEssenceTransporter.sendMail({
    from: `"Eldeco Quint Essence Leads" <${process.env.PLOT_MAIL_USER}>`,
    to: LEAD_TO,
    replyTo: lead.email || undefined,
    subject: `${isEnquiry ? "Enquiry" : "Brochure lead"}: ${lead.name}`.replace(/[\r\n]+/g, " ").slice(0, 180),
    text: rows.map(([k, v]) => `${k}: ${v || "-"}`).join("\n"),
    html: `
      <h2 style="font-family:Arial,sans-serif">New lead: Eldeco Quint Essence</h2>
      <table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px;min-width:420px">
        ${rows.map(([k, v]) => `<tr>
          <td style="padding:8px 12px;border:1px solid #e5e7eb;background:#f9fafb;font-weight:600;width:35%">${k}</td>
          <td style="padding:8px 12px;border:1px solid #e5e7eb">${esc(v) || "-"}</td>
        </tr>`).join("")}
      </table>`,
  });
};
