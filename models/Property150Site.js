import mongoose from "mongoose";

// Editable website content for Property150Noida.com (texts, contact details,
// images, lead email). One document, key "site". Anything not set here falls
// back to the defaults built into the website.
const property150SiteSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: "site" },
    data: { type: mongoose.Schema.Types.Mixed, default: {} },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Property150Admin" },
  },
  { timestamps: true, minimize: false, collection: "property150site" }
);

export default mongoose.models.Property150Site || mongoose.model("Property150Site", property150SiteSchema);
