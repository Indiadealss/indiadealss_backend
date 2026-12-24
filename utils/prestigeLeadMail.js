import { quintEssenceTransporter as transporter } from "./quintEssenceLeadMail.js";

// Enquiries from the Prestige Group Sector 150 Noida website.
// Sent from PLOT_MAIL_USER to PRESTIGE_LEAD_TO.
const LEAD_TO = process.env.PRESTIGE_LEAD_TO || "indiadealsgroup@gmail.com";

export const sendPrestigeLeadMail = async (lead) => {
  if (!process.env.PLOT_MAIL_USER || !process.env.PLOT_MAIL_PASS) throw new Error("PLOT_MAIL_USER / PLOT_MAIL_PASS not set");
  const rows = [
    ["Name", lead.name],
    ["Mobile", lead.extra?.mobileVerified ? `${lead.mobile_no} (OTP verified)` : lead.mobile_no],
    ["Email", lead.email],
    ["Apartment", lead.extra?.requirement],
    ["Plans to visit", lead.extra?.visitPlan],
    ["Time (IST)", new Date(lead.createdAt || Date.now()).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })],
  ];
  await transporter.sendMail({
    from: `"Prestige Sector 150 Leads" <${process.env.PLOT_MAIL_USER}>`,
    to: LEAD_TO,
    replyTo: lead.email || undefined,
    subject: "Prestige Sector 150 New Leads",
    text: `New lead: Prestige Group Sector 150 Noida\n\n${rows.map(([k, v]) => `${k}: ${v || "-"}`).join("\n")}`,
  });
};
