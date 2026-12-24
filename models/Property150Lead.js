import mongoose from "mongoose";

// Enquiries from the Property150Noida.com website (project page, contact page,
// newsletter). Saved even when the notification email fails, so no lead is lost.
export const LEAD_SOURCES = ["enquiry", "contact", "newsletter", "register"];

const property150LeadSchema = new mongoose.Schema(
  {
    source: { type: String, enum: LEAD_SOURCES, default: "enquiry" },
    name: { type: String, trim: true, maxlength: 100 },
    phone: { type: String, trim: true, maxlength: 20 },
    email: { type: String, trim: true, lowercase: true, maxlength: 120 },
    subject: { type: String, trim: true, maxlength: 150 },
    message: { type: String, trim: true, maxlength: 2000 },
    project: { type: String, trim: true, maxlength: 120 }, // project title, if sent from a project page
    projectId: { type: String, trim: true, maxlength: 60 },
    page: { type: String, trim: true, maxlength: 300 }, // site path the form was on
    ip: { type: String, maxlength: 64 },
    userAgent: { type: String, maxlength: 300 },
    mailed: { type: Boolean, default: false },
    mailError: { type: String, maxlength: 300 },
  },
  { timestamps: true, collection: "property150leads" }
);

property150LeadSchema.index({ createdAt: -1 });

export default mongoose.models.Property150Lead || mongoose.model("Property150Lead", property150LeadSchema);
