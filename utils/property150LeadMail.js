import nodemailer from "nodemailer";
import fs from "fs";
import tls from "tls";
import dotenv from "dotenv";
dotenv.config();

// Lead notifications for Property150Noida.com.
// Sent from PLOT_MAIL_USER (indiadealsgroup@gmail.com, Gmail app password in
// PLOT_MAIL_PASS) to PROPERTY150_LEAD_TO.
export const LEAD_TO = process.env.PROPERTY150_LEAD_TO || "property150noida.com@gmail.com";

// Optional extra CA for local machines where antivirus intercepts SMTP TLS.
const extraCa = process.env.SMTP_EXTRA_CA && fs.existsSync(process.env.SMTP_EXTRA_CA)
  ? { ca: [...tls.rootCertificates, fs.readFileSync(process.env.SMTP_EXTRA_CA, "utf8")] }
  : undefined;

let transporter = null;
const getTransporter = () =>
  (transporter ||= nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 587,
    secure: false,
    auth: { user: process.env.PLOT_MAIL_USER, pass: process.env.PLOT_MAIL_PASS },
    tls: extraCa,
  }));

// Form values come from the public site, so escape them before putting them in HTML
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const row = (label, value) => `
  <tr>
    <td style="padding:8px 12px;border:1px solid #e5e7eb;background:#f9fafb;font-weight:600;width:35%">${label}</td>
    <td style="padding:8px 12px;border:1px solid #e5e7eb">${esc(value) || "-"}</td>
  </tr>`;

const SOURCE_LABEL = { enquiry: "Project enquiry", contact: "Contact form", newsletter: "Newsletter sign-up", register: "New account" };

// `to`: recipients set in the admin panel (array), or the default LEAD_TO
export function buildLeadMail(lead, to) {
  const when = new Date(lead.createdAt || Date.now()).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
  const what = lead.project || SOURCE_LABEL[lead.source] || "Website";
  const who = lead.name || lead.email || lead.phone || "Website visitor";
  return {
    from: `"Property150Noida.com Leads" <${process.env.PLOT_MAIL_USER}>`,
    to: Array.isArray(to) && to.length ? to.join(", ") : LEAD_TO,
    ...(lead.email ? { replyTo: lead.email } : {}),
    subject: `New lead: ${what} – ${who}`.replace(/[\r\n]+/g, " ").slice(0, 180),
    text: [
      `New lead from Property150Noida.com (${SOURCE_LABEL[lead.source] || lead.source})`,
      `Name: ${lead.name || "-"}`,
      `Phone: ${lead.phone || "-"}`,
      `Email: ${lead.email || "-"}`,
      `Project: ${lead.project || "-"}`,
      `Subject: ${lead.subject || "-"}`,
      `Message: ${lead.message || "-"}`,
      `Page: ${lead.page || "-"}`,
      `Time: ${when}`,
    ].join("\n"),
    html: `
      <h2 style="font-family:Arial,sans-serif;color:#161e2d">New lead from Property150Noida.com</h2>
      <table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px;min-width:420px">
        ${row("Type", SOURCE_LABEL[lead.source] || lead.source)}
        ${row("Name", lead.name)}
        ${row("Phone", lead.phone)}
        ${row("Email", lead.email)}
        ${row("Project", lead.project)}
        ${row("Subject", lead.subject)}
        ${row("Message", lead.message)}
        ${row("Page", lead.page)}
        ${row("Time (IST)", when)}
      </table>`,
  };
}

// Swappable for tests
export let sendLeadMail = async (lead, to) => {
  if (!process.env.PLOT_MAIL_USER || !process.env.PLOT_MAIL_PASS) throw new Error("PLOT_MAIL_USER / PLOT_MAIL_PASS not set");
  const info = await getTransporter().sendMail(buildLeadMail(lead, to));
  return info.messageId;
};
export const setSendLeadMail = (fn) => { sendLeadMail = fn; };

// Other site emails (e.g. password reset) from the same mailbox. Swappable for tests.
export let sendSiteMail = async ({ to, subject, text, html }) => {
  if (!process.env.PLOT_MAIL_USER || !process.env.PLOT_MAIL_PASS) throw new Error("PLOT_MAIL_USER / PLOT_MAIL_PASS not set");
  const info = await getTransporter().sendMail({
    from: `"Property150Noida.com" <${process.env.PLOT_MAIL_USER}>`,
    to,
    subject: String(subject).replace(/[\r\n]+/g, " ").slice(0, 180),
    text,
    html,
  });
  return info.messageId;
};
export const setSendSiteMail = (fn) => { sendSiteMail = fn; };
