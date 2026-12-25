import crypto from "crypto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { BrandsdoorSiteAdmin } from "../models/BrandsdoorSite.js";

// ---------- token ----------

// Signed with a key derived from JWT_SECRET, so these are not valid portal
// logins and portal logins are not valid here.
const SCOPE = "brandsdoor-site-admin";
const key = () => {
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is not set");
  return crypto.createHmac("sha256", process.env.JWT_SECRET).update(SCOPE).digest("hex");
};
const signToken = (admin) =>
  jwt.sign({ sub: String(admin._id), scope: SCOPE, pv: admin.passwordVersion }, key(), { expiresIn: "7d" });

// Lets a request through only with "Authorization: Bearer <token>" from login
export const requireBrandsdoorAdmin = async (req, res, next) => {
  const header = req.headers.authorization || "";
  const expired = () => res.status(401).json({ message: "Your login has expired. Please log in again." });
  let payload;
  try {
    payload = jwt.verify(header.startsWith("Bearer ") ? header.slice(7).trim() : "", key());
  } catch {
    return expired();
  }
  try {
    if (payload.scope !== SCOPE || !mongoose.isValidObjectId(payload.sub)) return expired();
    const admin = await BrandsdoorSiteAdmin.findById(payload.sub).select("-passwordHash").lean();
    if (!admin?.active || admin.passwordVersion !== payload.pv) return expired();
    req.brandsdoorAdmin = admin;
    next();
  } catch (err) {
    console.error("Brandsdoor site auth error:", err?.message || err);
    res.status(500).json({ message: "Server error" });
  }
};

// ---------- login limits ----------

const MAX_FAILS = 8; // per IP and per email, in WINDOW_MS
const WINDOW_MS = 15 * 60 * 1000;
const fails = new Map(); // key -> { n, until }
const ipOf = (req) => String(req.headers["x-forwarded-for"] || req.ip || "").split(",")[0].trim();
const blocked = (k) => {
  const f = fails.get(k);
  return !!f && f.until > Date.now() && f.n >= MAX_FAILS;
};
const addFail = (k) => {
  if (fails.size > 5000) fails.clear();
  const f = fails.get(k);
  if (!f || f.until < Date.now()) fails.set(k, { n: 1, until: Date.now() + WINDOW_MS });
  else f.n++;
};

// compared against when the email is unknown, so both cases take as long
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 12);

// ---------- handlers ----------

// POST /api/brandsdoor-site/admin/login  { email, password }
export const login = async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase().slice(0, 200);
    const password = String(req.body?.password || "").slice(0, 200);
    if (!email || !password) return res.status(400).json({ message: "Enter your email and password" });

    const keys = ["ip:" + ipOf(req), "email:" + email];
    if (keys.some(blocked))
      return res.status(429).json({ message: "Too many wrong tries. Please wait 15 minutes and try again." });

    const admin = await BrandsdoorSiteAdmin.findOne({ email });
    const ok = await bcrypt.compare(password, admin?.passwordHash || DUMMY_HASH);
    if (!admin?.active || !ok) {
      keys.forEach(addFail);
      return res.status(401).json({ message: "Wrong email or password" });
    }
    keys.forEach((k) => fails.delete(k));
    admin.lastLoginAt = new Date();
    await admin.save();
    res.json({ token: signToken(admin), email: admin.email });
  } catch (err) {
    console.error("Brandsdoor site login error:", err?.message || err);
    res.status(500).json({ message: "Server error" });
  }
};

// POST /api/brandsdoor-site/admin/password  { currentPassword, newPassword }
export const changePassword = async (req, res) => {
  try {
    const current = String(req.body?.currentPassword || "");
    const next = String(req.body?.newPassword || "");
    if (next.length < 8 || next.length > 72)
      return res.status(400).json({ message: "The new password must be 8 to 72 characters" });

    const admin = await BrandsdoorSiteAdmin.findById(req.brandsdoorAdmin._id);
    if (!admin || !(await bcrypt.compare(current, admin.passwordHash)))
      return res.status(400).json({ message: "The current password is wrong" });

    admin.passwordHash = await bcrypt.hash(next, 12);
    admin.passwordVersion += 1; // logs out other devices
    await admin.save();
    res.json({ token: signToken(admin) });
  } catch (err) {
    console.error("Brandsdoor site password error:", err?.message || err);
    res.status(500).json({ message: "Server error" });
  }
};
