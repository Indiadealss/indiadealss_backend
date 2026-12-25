import mongoose from "mongoose";
import { BrandsdoorBlog, BrandsdoorFaq } from "../models/BrandsdoorSite.js";
import { putImage, toWebp } from "./property150Controller.js";

const S3_FOLDER = "brandsdoor-site";
const BLOG_FIELDS = ["title", "category", "author", "image", "alt", "excerpt", "content"];
const FAQ_FIELDS = ["question", "answer", "image", "alt"];

// Turns errors into clear messages, so the handlers below stay short
const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    if (err?.name === "ValidationError")
      return res.status(400).json({ message: Object.values(err.errors).map((e) => e.message).join(", ") });
    if (err?.code === 11000) return res.status(409).json({ message: "This already exists. Please try again." });
    console.error("brandsdoor-site:", err);
    res.status(500).json({ message: "Server error" });
  }
};

// Only the listed text fields, plus "published", can be set from the panel
const pick = (body = {}, fields) => {
  const out = {};
  for (const k of fields) if (typeof body[k] === "string") out[k] = body[k];
  if (typeof body.published === "boolean") out.published = body.published;
  return out;
};
const pickBlog = (body) => {
  const out = pick(body, BLOG_FIELDS);
  if (body?.date) out.date = body.date;
  return out;
};

const BLOG_SORT = { date: -1, createdAt: -1 };
const FAQ_SORT = { sortOrder: 1, createdAt: 1 };

// ---------- public ----------

export const listBlogs = handle(async (req, res) => {
  const blogs = await BrandsdoorBlog.find({ published: true }).sort(BLOG_SORT).select("-content -__v").lean();
  res.json({ blogs });
});

export const getBlog = handle(async (req, res) => {
  const blog = await BrandsdoorBlog.findOne({ slug: String(req.params.slug), published: true }).select("-__v").lean();
  if (!blog) return res.status(404).json({ message: "Blog not found" });
  res.json({ blog });
});

export const listFaqs = handle(async (req, res) => {
  const faqs = await BrandsdoorFaq.find({ published: true }).sort(FAQ_SORT).select("-__v").lean();
  res.json({ faqs });
});

// ---------- admin ----------

const crud = (Model, name, pickFields, sort) => ({
  list: handle(async (req, res) => {
    res.json({ items: await Model.find().sort(sort).select("-__v").lean() });
  }),
  create: handle(async (req, res) => {
    const data = pickFields(req.body);
    if (Model === BrandsdoorFaq) {
      const last = await Model.findOne().sort({ sortOrder: -1 }).lean();
      data.sortOrder = (last?.sortOrder ?? 0) + 1; // new questions go last
    }
    res.status(201).json({ item: await Model.create(data) });
  }),
  update: handle(async (req, res) => {
    const item = mongoose.isValidObjectId(req.params.id) && (await Model.findById(req.params.id));
    if (!item) return res.status(404).json({ message: `${name} not found` });
    item.set(pickFields(req.body));
    await item.save();
    res.json({ item });
  }),
  remove: handle(async (req, res) => {
    const item = mongoose.isValidObjectId(req.params.id) && (await Model.findByIdAndDelete(req.params.id));
    if (!item) return res.status(404).json({ message: `${name} not found` });
    res.json({ ok: true });
  }),
});

export const adminBlogs = crud(BrandsdoorBlog, "Blog", pickBlog, BLOG_SORT);
export const adminFaqs = crud(BrandsdoorFaq, "FAQ", (b) => pick(b, FAQ_FIELDS), FAQ_SORT);

// PUT /admin/faq-order  { ids: [...] } in the order they should show
export const orderFaqs = handle(async (req, res) => {
  const ids = req.body?.ids;
  if (!Array.isArray(ids) || !ids.length || ids.length > 500 || !ids.every((id) => typeof id === "string" && mongoose.isValidObjectId(id)))
    return res.status(400).json({ message: "The order is not valid" });
  await BrandsdoorFaq.bulkWrite(
    ids.map((id, i) => ({ updateOne: { filter: { _id: new mongoose.Types.ObjectId(id) }, update: { $set: { sortOrder: i + 1 } } } }))
  );
  res.json({ ok: true });
});

// POST /admin/upload  (multipart, field "image")
export const uploadImage = handle(async (req, res) => {
  if (!req.file) return res.status(400).json({ message: "No image received" });
  const { buffer, contentType, ext } = await toWebp(req.file);
  const base = req.file.originalname.replace(/\.[^.]+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "image";
  const safeExt = ext.replace(/[^a-z0-9]/g, "").slice(0, 5) || "jpg";
  const url = await putImage(`${S3_FOLDER}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${base}.${safeExt}`, buffer, contentType);
  res.status(201).json({ url });
});
