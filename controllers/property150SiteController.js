import Property150Site from "../models/Property150Site.js";

const MAX_BYTES = 300 * 1024;
const MAX_DEPTH = 6;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Keys that only the admin panel may read (never sent to the public site)
const PRIVATE_KEYS = ["leads"];

// Only plain JSON (objects, arrays, strings, numbers, booleans, null) with no
// "$" or "." keys, so nothing odd ends up in MongoDB.
function clean(v, depth = 0) {
  if (depth > MAX_DEPTH) throw new Error("Content is nested too deeply");
  if (v === null || typeof v === "boolean") return v;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") return v.slice(0, 20000);
  if (Array.isArray(v)) return v.slice(0, 200).map((x) => clean(x, depth + 1));
  if (typeof v === "object") {
    const out = {};
    for (const [k, x] of Object.entries(v)) {
      if (!/^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(k)) throw new Error(`Invalid field name: ${k}`);
      out[k] = clean(x, depth + 1);
    }
    return out;
  }
  return null;
}

export const parseLeadEmails = (v) =>
  String(v || "")
    .split(/[,\s;]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

async function loadSite() {
  const doc = await Property150Site.findOne({ key: "site" }).lean();
  return doc?.data || {};
}

// Lead recipients set in the admin panel, or null to use the default
export async function getLeadRecipients() {
  try {
    const list = parseLeadEmails((await loadSite())?.leads?.emails).filter((e) => EMAIL_RE.test(e));
    return list.length ? list.slice(0, 5) : null;
  } catch {
    return null;
  }
}

// GET /api/property150/site (public)
export const getPublicSite = async (req, res) => {
  try {
    const data = { ...(await loadSite()) };
    for (const k of PRIVATE_KEYS) delete data[k];
    res.set("Cache-Control", "no-cache");
    res.json({ site: data });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

// GET /api/property150/admin/site
export const getAdminSite = async (req, res) => {
  try {
    const doc = await Property150Site.findOne({ key: "site" }).lean();
    res.json({ site: doc?.data || {}, updatedAt: doc?.updatedAt || null });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

// PUT /api/property150/admin/site  body: { site: {...} }
export const updateAdminSite = async (req, res) => {
  try {
    const raw = req.body?.site;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return res.status(400).json({ message: "Nothing to save" });
    if (Buffer.byteLength(JSON.stringify(raw)) > MAX_BYTES) return res.status(400).json({ message: "Content is too large" });
    let data;
    try {
      data = clean(raw);
    } catch (e) {
      return res.status(400).json({ message: e.message });
    }
    const emails = parseLeadEmails(data?.leads?.emails);
    const bad = emails.find((e) => !EMAIL_RE.test(e));
    if (bad) return res.status(400).json({ message: `Lead email is not valid: ${bad}` });
    if (emails.length > 5) return res.status(400).json({ message: "Use at most 5 lead emails" });

    const userId = req.user?.user_id || req.user?.id;
    const doc = await Property150Site.findOneAndUpdate(
      { key: "site" },
      { $set: { data, updatedBy: userId } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();
    res.json({ site: doc.data, updatedAt: doc.updatedAt });
  } catch (err) {
    console.error("Property150 site save error:", err?.message || err);
    res.status(500).json({ message: "Server error" });
  }
};
