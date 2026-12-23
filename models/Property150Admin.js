import mongoose from "mongoose";

// Admin accounts for the Property150Noida.com admin panel only. Separate from
// the portal's users: these cannot log in to indiadealsgroup, and portal
// admins cannot log in here. Create one with scripts/createProperty150Admin.js.
const property150AdminSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, trim: true, default: "" },
    passwordHash: { type: String, required: true },
    // bumped on every password change, so older logins stop working
    passwordVersion: { type: Number, default: 1 },
    active: { type: Boolean, default: true },
    lastLoginAt: { type: Date },
  },
  { timestamps: true, collection: "property150admins" }
);

export default mongoose.models.Property150Admin || mongoose.model("Property150Admin", property150AdminSchema);
