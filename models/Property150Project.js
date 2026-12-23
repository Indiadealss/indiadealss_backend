import mongoose from "mongoose";

// Residential and commercial projects shown on the Property150Noida.com website.
// Kept in their own collection so they never mix with the portal's listings.
//
// Prices are in LAKHS of rupees (210 = ₹2.10 Cr), sizes in sq ft.
// null means "not published" and the site shows "Price on request" / "On request".

// The three stages the admin panel offers (the site's menu tabs).
export const PROJECT_STATUSES = ["Pre Launch", "Under Construction", "Ready to Move"];
// Older values still accepted; the site lists them under Pre Launch and
// Under Construction.
export const LEGACY_STATUSES = ["New Launch", "Nearing Possession"];
export const PROJECT_CATEGORIES = ["Residential", "Commercial"];

const slugify = (t) =>
  String(t || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

const property150ProjectSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, unique: true, index: true },
    builder: { type: String, required: true, trim: true, maxlength: 120 },
    sector: { type: String, default: "Sector 150", trim: true },
    city: { type: String, default: "Noida", trim: true },

    bhk: [{ type: Number, min: 1, max: 10 }],
    config: { type: String, trim: true, maxlength: 80 }, // e.g. "3 & 4 BHK"
    type: { type: [String], default: ["Apartment"] },

    price: { type: Number, default: null, min: 0 }, // lakhs
    priceMax: { type: Number, default: null, min: 0 },
    sqft: { type: Number, default: null, min: 0 },
    sqftMax: { type: Number, default: null, min: 0 },

    category: { type: String, enum: PROJECT_CATEGORIES, default: "Residential", index: true },
    status: { type: String, enum: [...PROJECT_STATUSES, ...LEGACY_STATUSES], default: "Under Construction" },
    possession: { type: String, trim: true, maxlength: 120 },
    rera: { type: String, trim: true, maxlength: 80 },

    towers: { type: Number, default: null },
    floors: { type: Number, default: null },
    units: { type: Number, default: null },
    landArea: { type: String, trim: true, maxlength: 60 },

    description: { type: String, trim: true, maxlength: 4000 },
    features: { type: [String], default: [] },

    coverImage: { type: String, trim: true }, // full URL or site path
    gallery: { type: [String], default: [] },

    lat: { type: Number, default: null },
    long: { type: Number, default: null },

    published: { type: Boolean, default: true, index: true },
    sortOrder: { type: Number, default: 0 },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "Property150Admin" },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Property150Admin" },
  },
  { timestamps: true }
);

// Keep slug in step with the title, and unique.
property150ProjectSchema.pre("validate", async function (next) {
  if (!this.isModified("title") && this.slug) return next();
  const base = slugify(this.title) || "project";
  let slug = base;
  let n = 2;
  const Model = this.constructor;
  while (await Model.exists({ slug, _id: { $ne: this._id } })) {
    slug = `${base}-${n++}`;
  }
  this.slug = slug;
  next();
});

const Property150Project = mongoose.model(
  "Property150Project",
  property150ProjectSchema,
  "property150projects"
);

export default Property150Project;
