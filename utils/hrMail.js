import nodemailer from "nodemailer";
import fs from "fs";
import tls from "tls";
import dotenv from "dotenv";
import { currentTenant } from "../config/hrTenant.js";
dotenv.config();

// HR app emails (payslips, offer letters), sent from each company's own HR mailbox (Gmail / Google
// Workspace app password):
//   IndiaDeals: HR_MAIL_USER / HR_MAIL_PASS, or the portal's MAIL_USER / MAIL_PASS when those aren't set
//   Brandsdoor: HR_BRANDSDOOR_MAIL_USER / HR_BRANDSDOOR_MAIL_PASS
// Payslips of a company with no mailbox of its own fall back to the IndiaDeals one; offer letters
// don't, so a candidate never gets another company's letter from the wrong address.
const ACCOUNTS = {
  indiadeals: () => ({ user: process.env.HR_MAIL_USER || process.env.MAIL_USER, pass: process.env.HR_MAIL_PASS || process.env.MAIL_PASS }),
  brandsdoor: () => ({ user: process.env.HR_BRANDSDOOR_MAIL_USER, pass: process.env.HR_BRANDSDOOR_MAIL_PASS }),
};
const ready = (a) => !!(a?.user && a?.pass);
const account = ({ strict = false } = {}) => {
  const own = (ACCOUNTS[currentTenant()] || ACCOUNTS.indiadeals)();
  if (ready(own) || strict) return own;
  return ACCOUNTS.indiadeals();
};

const extraCa = process.env.SMTP_EXTRA_CA && fs.existsSync(process.env.SMTP_EXTRA_CA)
  ? { ca: [...tls.rootCertificates, fs.readFileSync(process.env.SMTP_EXTRA_CA, "utf8")] }
  : undefined;

const transporters = new Map(); // one per mailbox
const getTransporter = ({ user, pass }) => {
  if (!transporters.has(user)) {
    transporters.set(user, nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      auth: { user, pass: String(pass).replace(/\s+/g, "") }, // app passwords are often copied with spaces
      tls: extraCa
    }));
  }
  return transporters.get(user);
};

export const hrMailReady = () => ready(account());
export const offerMailReady = () => ready(account({ strict: true }));

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// pdfBase64: the payslip PDF made in the browser
export const sendPayslipMail = async ({ to, company, employeeName, monthLabel, net, pdfBase64, filename }) => {
  const acc = account();
  await getTransporter(acc).sendMail({
    from: `"${company} HR" <${acc.user}>`,
    to,
    subject: `Payslip for ${monthLabel} - ${company}`,
    html: `
      <p>Dear ${esc(employeeName)},</p>
      <p>Please find attached your payslip for <b>${esc(monthLabel)}</b>.</p>
      <p>Net pay: <b>₹${Number(net || 0).toLocaleString("en-IN")}</b></p>
      <p>This is a system-generated email. For any questions about your salary, please contact HR.</p>
      <p>Regards,<br/>${esc(company)} HR</p>`,
    attachments: [{ filename, content: Buffer.from(pdfBase64, "base64"), contentType: "application/pdf" }]
  });
};

// pdfBase64: the offer letter PDF (letterhead, seal, signature) made in the browser
export const sendOfferMail = async ({ to, company, who, designation, joiningDate, pdfBase64, filename }) => {
  const acc = account({ strict: true });
  await getTransporter(acc).sendMail({
    from: `"${company} HR" <${acc.user}>`,
    replyTo: acc.user,
    to,
    subject: `Offer Letter - ${designation} - ${company}`,
    html: `
      <p>Dear ${esc(who)},</p>
      <p>Congratulations! We are pleased to offer you the position of <b>${esc(designation)}</b> at ${esc(company)}.</p>
      <p>Please find your offer letter attached.${joiningDate ? ` Your date of joining is <b>${esc(joiningDate)}</b>.` : ""}</p>
      <p>Kindly sign and return a copy of the letter as confirmation of your acceptance, or reply to this email if you have any questions.</p>
      <p>Regards,<br/>HR Team<br/>${esc(company)}</p>`,
    attachments: [{ filename, content: Buffer.from(pdfBase64, "base64"), contentType: "application/pdf" }]
  });
};
