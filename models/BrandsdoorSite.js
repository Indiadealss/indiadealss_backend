import mongoose from "mongoose";

// Content and admin accounts of The Brands Door marketing website. Kept in
// their own collections: separate from the portal's "blogs" and "users".

const slugify = (t) =>
  String(t || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 100);

// A full http(s) URL or a path on the website ("/Images/...")
const image = {
  type: String,
  trim: true,
  default: "",
  maxlength: 1000,
  validate: { validator: (v) => !v || /^(https?:\/\/|\/(?!\/))/.test(v), message: "The image address is not valid" },
};

const blogSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, "Title is required"], trim: true, maxlength: 200 },
    slug: { type: String, unique: true },
    category: { type: String, trim: true, default: "", maxlength: 60 },
    author: { type: String, trim: true, default: "The Brands Door", maxlength: 80 },
    date: { type: Date, default: Date.now },
    image,
    alt: { type: String, trim: true, default: "", maxlength: 300 },
    excerpt: { type: String, trim: true, default: "", maxlength: 500 },
    content: { type: String, default: "", maxlength: 100000 }, // light markup, see BlogContent.jsx in the website
    published: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, collection: "brandsdoorblogs" }
);

// The slug is made once, from the first title, so shared links keep working
// when the title is edited later.
blogSchema.pre("validate", async function () {
  if (this.slug) return;
  const base = slugify(this.title) || "post";
  let slug = base;
  for (let n = 2; await this.constructor.exists({ slug }); n++) slug = `${base}-${n}`;
  this.slug = slug;
});

const faqSchema = new mongoose.Schema(
  {
    question: { type: String, required: [true, "Question is required"], trim: true, maxlength: 300 },
    answer: { type: String, required: [true, "Answer is required"], trim: true, maxlength: 5000 },
    image,
    alt: { type: String, trim: true, default: "", maxlength: 300 },
    sortOrder: { type: Number, default: 0 },
    published: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, collection: "brandsdoorfaqs" }
);

// Create one with scripts/setupBrandsdoorSite.js
const adminSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    // bumped on every password change, so older logins stop working
    passwordVersion: { type: Number, default: 1 },
    active: { type: Boolean, default: true },
    lastLoginAt: { type: Date },
  },
  { timestamps: true, collection: "brandsdoorsiteadmins" }
);

export const BrandsdoorBlog = mongoose.model("BrandsdoorBlog", blogSchema);
export const BrandsdoorFaq = mongoose.model("BrandsdoorFaq", faqSchema);
export const BrandsdoorSiteAdmin = mongoose.model("BrandsdoorSiteAdmin", adminSchema);
