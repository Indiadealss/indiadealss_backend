import nodemailer from "nodemailer";
import { google } from "googleapis";
import path from "path";
import fs from "fs";
import tls from "tls";
import dotenv from "dotenv";
dotenv.config();

// Optional extra CA for local machines where antivirus (e.g. AVG Mail Shield) intercepts SMTP TLS.
// Leave SMTP_EXTRA_CA unset in production.
const extraCa = process.env.SMTP_EXTRA_CA && fs.existsSync(process.env.SMTP_EXTRA_CA)
    ? { ca: [...tls.rootCertificates, fs.readFileSync(process.env.SMTP_EXTRA_CA, "utf8")] }
    : undefined;

const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 587,
    secure:false,
    auth: {
        user: process.env.MAIL_USER, // your  email
        pass: process.env.MAIL_PASS // app password
    },
    tls: extraCa,
});

export const sendLeadMail = async (lead,property,propertyOwner, leadData) => {
    console.log(propertyOwner?.email,'email of owner',process.env.MAIL_USER,'mail user');
    const mailOptions = {
        from: `"${property.projectname}" <${process.env.MAIL_USER}>`,
    to: "indiadealsgroup@gmail.com",
    cc: "brandsdoor.in@gmail.com",
    subject: ` New Lead from ${lead.Name}`,
    html: `
      <h2>New Lead Details</h2>
      <p><b>Name:</b> ${lead.Name || "Guest"}</p>
      <p><b>Phone:</b> ${lead.PhoneNumber}</p>
      <p><b>Email:</b> ${leadData.email || "-"}</p>
      <p><b>Project:</b> ${property.projectname}</p>
      <p><b>Requirements:</b> ${leadData.requirement || leadData.Requirements || "-"}</p>
      <p><b>Message:</b> ${lead.message || "-"}</p>
      <hr />
      <p>Generated at: ${new Date().toLocaleString()}</p>
      `
    };

    const info = await transporter.sendMail(mailOptions);
    console.log(`✅ Lead mail sent: ${info.messageId} → ${info.accepted.join(", ")}`);
};

// visitor-typed text goes into HTML, so escape it
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// DSI website pop-up enquiry form (controllers/enquiryController.js)
export const sendEnquiryMail = async ({ Name, PhoneNumber, email, Requirements, projectname, page }) => {
    const info = await transporter.sendMail({
        from: `"IndiaDeals Website Enquiry" <${process.env.MAIL_USER}>`,
        to: "indiadealsgroup@gmail.com",
        replyTo: email || undefined,
        subject: `New Enquiry from ${String(Name || "Visitor").replace(/[\r\n]+/g, " ")}${projectname ? ` — ${String(projectname).replace(/[\r\n]+/g, " ")}` : ""}`,
        html: `
      <h2>New Website Enquiry (pop-up form)</h2>
      <p><b>Name:</b> ${esc(Name)}</p>
      <p><b>Phone:</b> +91 ${esc(PhoneNumber)} <i>(verified by OTP)</i></p>
      <p><b>Email:</b> ${esc(email) || "-"}</p>
      <p><b>Project:</b> ${esc(projectname) || "-"}</p>
      <p><b>Requirement:</b> ${esc(Requirements) || "-"}</p>
      <p><b>Page:</b> ${esc(page) || "-"}</p>
      <hr />
      <p>Generated at: ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
      `,
    });
    console.log(`✅ Enquiry mail sent: ${info.messageId} → ${info.accepted.join(", ")}`);
};

export const sendMailmessage = async (data, leadData) => {

  console.log(data, leadData, 'hello sir');
  
  const mailOptions = {
        from: `"${data.projectname}" <${process.env.MAIL_USER}>`,
        to: 'indiadealsgroup@gmail.com',
        cc: 'brandsdoor.in@gmail.com',
        subject: ` New Lead from ${data.Name}`,
        html: `
      <h2>New Lead Details</h2>
      <p><b>Name:</b> ${data.Name || "Guest"}</p>
      <p><b>Phone:</b> ${data.PhoneNumber}</p>
      <p><b>Email:</b> ${leadData.email || "-"}</p>
      <p><b>Project:</b> ${data.projectname}</p>
      <p><b>Requirements:</b> ${leadData.requirement || leadData.Requirement || "-"}</p>
      <p><b>Message:</b> ${data.message || "-"}</p>
      <hr />
      <p>Generated at: ${new Date().toLocaleString()}</p>
      `
    };
    const info = await transporter.sendMail(mailOptions);
    console.log(`✅ Lead mail sent: ${info.messageId} → ${info.accepted.join(", ")}`);
    
}


const auth = new google.auth.GoogleAuth({
  keyFile: path.join(process.cwd(), "utils/credentials.json"),
  scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});

const sheets = google.sheets({ version: "v4", auth });

export const addData = async (data, leadData) => {
  try {
    const spreadsheetId = process.env.GOOGLE_SHEET_ID;

    if (!spreadsheetId) {
      throw new Error("❌ GOOGLE_SHEET_ID missing in .env");
    }

    const now = new Date();

    const time = now.toLocaleTimeString("en-IN", {
  timeZone: "Asia/Kolkata",
});

  console.log(leadData,'leadData')
    const row = [[
      now.toLocaleDateString(),
      time,
      data.projectname || "",
      data.Name || "",
      data.PhoneNumber || "",
      leadData?.email || "",
      data.message || data.purpose || "-"
    ]];

    // 🔥 Force auth check (important for debugging)
    await auth.getClient();
    console.log("✅ Google Auth Success");

    const response = await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: "Sheet1!A1",
      valueInputOption: "USER_ENTERED",
      requestBody: {
        values: row,
      },
    });

    console.log("✅ Data added to Google Sheet");
    return response.data;

  } catch (error) {
    console.error("❌ Google Sheets Error:");
    console.error(error.response?.data || error.message || error);
  }
};

export const addHomeData = async (data, leadData) => {
  try {
    const spreadsheetIdHome = process.env.Home_page_SHEET_ID;

    if (!spreadsheetIdHome) {
      throw new Error("❌ Home_page_SHEET_ID missing in .env");
    }

    const now = new Date();

    const time = now.toLocaleTimeString("en-IN", {
  timeZone: "Asia/Kolkata",
});

  console.log(leadData,'leadData')
    const row = [[
      now.toLocaleDateString(),
      time,
      data.projectname || "",
      data.Name || "",
      data.PhoneNumber || "",
      leadData?.email || "",
      data.message ||  "-"
    ]];

    // 🔥 Force auth check (important for debugging)
    await auth.getClient();
    console.log("✅ Google Auth Success");

    const response = await sheets.spreadsheets.values.append({
      spreadsheetId: spreadsheetIdHome,
      range: "Sheet1!A1",
      valueInputOption: "USER_ENTERED",
      requestBody: {
        values: row,
      },
    });

    console.log("✅ Data added to Google Sheet");
    return response.data;

  } catch (error) {
    console.error("❌ Google Sheets Error:");
    console.error(error.response?.data || error.message || error);
  }
};