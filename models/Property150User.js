import mongoose from "mongoose";

// Visitors who register on Property150Noida.com. Separate from the portal's
// users and from Property150's admin accounts.
const property150UserSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, maxlength: 100, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 120 },
    phone: { type: String, trim: true, maxlength: 20, default: "" },
    passwordHash: { type: String, required: true },
    // bumped on every password change or reset, so older logins stop working
    passwordVersion: { type: Number, default: 1 },
    active: { type: Boolean, default: true },
    saved: { type: [String], default: [] }, // project slugs
    resetTokenHash: { type: String },
    resetTokenExpires: { type: Date },
    lastLoginAt: { type: Date },
  },
  { timestamps: true, collection: "property150users" }
);

export default mongoose.models.Property150User || mongoose.model("Property150User", property150UserSchema);
