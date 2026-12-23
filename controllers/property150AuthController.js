import bcrypt from "bcrypt";
import Property150Admin from "../models/Property150Admin.js";
import { signAdminToken } from "../utils/property150AdminToken.js";

export const MIN_PASSWORD = 8;
const MAX_FAILS = 8; // per IP and per email, in WINDOW_MS
const WINDOW_MS = 15 * 60 * 1000;
const fails = new Map(); // key -> { n, until }

const ipOf = (req) => String(req.headers["x-forwarded-for"] || req.ip || "").split(",")[0].trim();
const blocked = (k) => {
  const f = fails.get(k);
  if (!f) return false;
  if (f.until < Date.now()) {
    fails.delete(k);
    return false;
  }
  return f.n >= MAX_FAILS;
};
const addFail = (k) => {
  const f = fails.get(k);
  if (!f || f.until < Date.now()) fails.set(k, { n: 1, until: Date.now() + WINDOW_MS });
  else f.n++;
  if (fails.size > 5000) fails.clear();
};
export const resetLoginLimits = () => fails.clear();

// a real hash to compare against when the email is unknown, so both cases take as long
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

// POST /api/property150/admin/login  { email, password }
export const login = async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase().slice(0, 200);
    const password = String(req.body?.password || "").slice(0, 200);
    if (!email || !password) return res.status(400).json({ message: "Enter your email and password" });

    const ipKey = "ip:" + ipOf(req);
    const emailKey = "email:" + email;
    if (blocked(ipKey) || blocked(emailKey))
      return res.status(429).json({ message: "Too many wrong tries. Please wait 15 minutes and try again." });

    const admin = await Property150Admin.findOne({ email });
    const ok = await bcrypt.compare(password, admin?.passwordHash || DUMMY_HASH);
    if (!admin || !ok || !admin.active) {
      addFail(ipKey);
      addFail(emailKey);
      return res.status(401).json({ message: "Wrong email or password" });
    }
    fails.delete(emailKey);
    admin.lastLoginAt = new Date();
    await admin.save();
    res.json({ token: signAdminToken(admin), admin: { email: admin.email, name: admin.name } });
  } catch (err) {
    console.error("Property150 admin login error:", err?.message || err);
    res.status(500).json({ message: "Server error" });
  }
};

// POST /api/property150/admin/password  { currentPassword, newPassword }
export const changePassword = async (req, res) => {
  try {
    const current = String(req.body?.currentPassword || "");
    const next = String(req.body?.newPassword || "");
    if (next.length < MIN_PASSWORD || next.length > 200)
      return res.status(400).json({ message: `The new password must be at least ${MIN_PASSWORD} characters` });

    const admin = await Property150Admin.findById(req.property150Admin._id);
    if (!admin || !(await bcrypt.compare(current, admin.passwordHash)))
      return res.status(400).json({ message: "The current password is wrong" });
    if (current === next) return res.status(400).json({ message: "The new password is the same as the current one" });

    admin.passwordHash = await bcrypt.hash(next, 12);
    admin.passwordVersion = (admin.passwordVersion || 1) + 1; // logs out other devices
    await admin.save();
    res.json({ ok: true, token: signAdminToken(admin) });
  } catch (err) {
    console.error("Property150 password change error:", err?.message || err);
    res.status(500).json({ message: "Server error" });
  }
};
