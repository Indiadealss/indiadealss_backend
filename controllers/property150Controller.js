import mongoose from "mongoose";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import Property150Project, { PROJECT_STATUSES, PROJECT_CATEGORIES } from "../models/Property150Project.js";

const REGION = "ap-south-1";
const S3_FOLDER = "property150noida";

// ---------- helpers ----------

const numOrNull = (v) => {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const strOrUndef = (v) => (typeof v === "string" ? v.trim() : undefined);

const strList = (v) => {
  if (Array.isArray(v)) return v.map((s) => String(s).trim()).filter(Boolean);
  if (typeof v === "string") return v.split(",").map((s) => s.trim()).filter(Boolean);
  return undefined;
};

// Only these fields can be set from the admin panel.
function pickProjectFields(body = {}) {
  const out = {};
  for (const k of ["title", "builder", "sector", "city", "config", "possession", "rera", "landArea", "description", "coverImage"]) {
    const v = strOrUndef(body[k]);
    if (v !== undefined) out[k] = v;
  }
  for (const k of ["price", "priceMax", "sqft", "sqftMax", "towers", "floors", "units", "lat", "long", "sortOrder"]) {
    if (k in body) out[k] = numOrNull(body[k]);
  }
  if ("sortOrder" in out && out.sortOrder === null) out.sortOrder = 0;
  if ("bhk" in body) {
    const list = strList(Array.isArray(body.bhk) ? body.bhk.map(String) : body.bhk) || [];
    out.bhk = [...new Set(list.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 10))].sort((a, b) => a - b);
  }
  for (const k of ["type", "features", "gallery"]) {
    const v = strList(body[k]);
    if (v !== undefined) out[k] = v;
  }
  if ("status" in body) out.status = body.status;
  if ("category" in body) out.category = body.category;
  if ("published" in body) out.published = body.published === true || body.published === "true";
  return out;
}

function findQuery(idOrSlug) {
  return mongoose.isValidObjectId(idOrSlug) ? { _id: idOrSlug } : { slug: idOrSlug };
}

const userId = (req) => req.user?.user_id || req.user?.id;

function sendError(res, err) {
  if (err?.name === "ValidationError") {
    return res.status(400).json({ message: Object.values(err.errors).map((e) => e.message).join(", ") });
  }
  if (err?.code === 11000) return res.status(409).json({ message: "A project with this name already exists" });
  console.error("property150:", err);
  return res.status(500).json({ message: "Server error" });
}

// ---------- public ----------

// GET /api/property150/projects  (published only)
export const listPublicProjects = async (req, res) => {
  try {
    const projects = await Property150Project.find({ published: true })
      .sort({ sortOrder: 1, createdAt: 1 })
      .select("-createdBy -updatedBy -__v")
      .lean();
    res.set("Cache-Control", "no-cache"); // admin changes show up on the next page load
    res.json({ projects });
  } catch (err) {
    sendError(res, err);
  }
};

// GET /api/property150/projects/:idOrSlug  (published only)
export const getPublicProject = async (req, res) => {
  try {
    const project = await Property150Project.findOne({ ...findQuery(req.params.idOrSlug), published: true })
      .select("-createdBy -updatedBy -__v")
      .lean();
    if (!project) return res.status(404).json({ message: "Project not found" });
    res.json({ project });
  } catch (err) {
    sendError(res, err);
  }
};

// ---------- admin ----------

// GET /api/property150/admin/me : lets the panel check the login is an admin
export const adminMe = async (req, res) => {
  const a = req.property150Admin || {};
  res.json({ ok: true, admin: { email: a.email, name: a.name }, statuses: PROJECT_STATUSES, categories: PROJECT_CATEGORIES });
};

// GET /api/property150/admin/projects  (all, including unpublished)
export const listAdminProjects = async (req, res) => {
  try {
    const projects = await Property150Project.find({})
      .sort({ sortOrder: 1, createdAt: 1 })
      .select("-__v")
      .lean();
    res.json({ projects });
  } catch (err) {
    sendError(res, err);
  }
};

// GET /api/property150/admin/projects/:id
export const getAdminProject = async (req, res) => {
  try {
    const project = await Property150Project.findOne(findQuery(req.params.id)).select("-__v").lean();
    if (!project) return res.status(404).json({ message: "Project not found" });
    res.json({ project });
  } catch (err) {
    sendError(res, err);
  }
};

// POST /api/property150/admin/projects
export const createProject = async (req, res) => {
  try {
    const data = pickProjectFields(req.body);
    const project = await Property150Project.create({ ...data, createdBy: userId(req), updatedBy: userId(req) });
    res.status(201).json({ project });
  } catch (err) {
    sendError(res, err);
  }
};

// PUT /api/property150/admin/projects/:id
export const updateProject = async (req, res) => {
  try {
    const project = await Property150Project.findOne(findQuery(req.params.id));
    if (!project) return res.status(404).json({ message: "Project not found" });
    project.set({ ...pickProjectFields(req.body), updatedBy: userId(req) });
    await project.save();
    res.json({ project });
  } catch (err) {
    sendError(res, err);
  }
};

// DELETE /api/property150/admin/projects/:id
export const deleteProject = async (req, res) => {
  try {
    const project = await Property150Project.findOneAndDelete(findQuery(req.params.id));
    if (!project) return res.status(404).json({ message: "Project not found" });
    res.json({ message: "Project deleted", id: project._id });
  } catch (err) {
    sendError(res, err);
  }
};

// ---------- image upload ----------

let s3;
const getS3 = () =>
  (s3 ||= new S3Client({
    region: REGION,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY,
      secretAccessKey: process.env.AWS_SECRET_KEY,
    },
  }));

// sharp is optional: if it can't load (for example Windows blocking its
// native binary on a dev machine), the original file is uploaded as is.
let sharpModule;
async function loadSharp() {
  if (sharpModule !== undefined) return sharpModule;
  try {
    sharpModule = (await import("sharp")).default;
  } catch {
    sharpModule = null;
  }
  return sharpModule;
}

export async function toWebp(file) {
  const sharp = await loadSharp();
  if (!sharp) return { buffer: file.buffer, contentType: file.mimetype, ext: (file.originalname.split(".").pop() || "jpg").toLowerCase() };
  try {
    const buffer = await sharp(file.buffer).rotate().resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
    return { buffer, contentType: "image/webp", ext: "webp" };
  } catch {
    return { buffer: file.buffer, contentType: file.mimetype, ext: (file.originalname.split(".").pop() || "jpg").toLowerCase() };
  }
}

// Swappable so tests can run without AWS.
export let putImage = async (key, buffer, contentType) => {
  await getS3().send(new PutObjectCommand({ Bucket: process.env.AWS_BUCKET, Key: key, Body: buffer, ContentType: contentType }));
  return `https://${process.env.AWS_BUCKET}.s3.${REGION}.amazonaws.com/${key}`;
};
export const setPutImage = (fn) => { putImage = fn; };

// POST /api/property150/admin/upload  (multipart, field "images", up to 10)
export const uploadImages = async (req, res) => {
  try {
    const files = req.files || [];
    if (!files.length) return res.status(400).json({ message: "No images received" });
    const urls = [];
    for (const file of files) {
      const { buffer, contentType, ext } = await toWebp(file);
      const base = file.originalname.replace(/\.[^.]+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "image";
      const key = `${S3_FOLDER}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${base}.${ext}`;
      urls.push(await putImage(key, buffer, contentType));
    }
    res.status(201).json({ urls });
  } catch (err) {
    sendError(res, err);
  }
};
