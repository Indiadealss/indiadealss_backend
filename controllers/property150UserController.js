import crypto from "crypto";
import bcrypt from "bcrypt";
import Property150User from "../models/Property150User.js";
import Property150Lead from "../models/Property150Lead.js";
import { signUserToken } from "../utils/property150UserToken.js";
import { sendLeadMail, sendSiteMail } from "../utils/property150LeadMail.js";
import { getLeadRecipients } from "./property150SiteController.js";
import { normalisePhone } from "./property150LeadController.js";

const MIN_PASSWORD = 8;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,99}$/;
const MAX_SAVED = 100;
const RESET_MINUTES = 60;
const SITE_URL = () => (process.env.PROPERTY150_SITE_URL || "https://www.property150noida.com").replace(/\/$/, "");

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const ipOf = (req) => String(req.headers["x-forwarded-for"] || req.ip || "").split(",")[0].trim();
const hashToken = (t) => crypto.createHash("sha256").update(t).digest("hex");

// --- small in-memory limits (per IP / per email) ---
const buckets = new Map(); // key -> { n, until }
const LIMITS = {
  login: { max: 10, ms: 15 * 60 * 1000 },
  register: { max: 10, ms: 60 * 60 * 1000 },
  forgot: { max: 5, ms: 60 * 60 * 1000 },
};
function hit(kind, key) {
  const { max, ms } = LIMITS[kind];
  const k = `${kind}:${key}`;
  const now = Date.now();
  let b = buckets.get(k);
  if (!b || b.until < now) b = { n: 0, until: now + ms };
  b.n++;
  buckets.set(k, b);
  if (buckets.size > 10000) for (const [kk, v] of buckets) if (v.until < now) buckets.delete(kk);
  return b.n > max;
}
const isBlocked = (kind, key) => {
  const b = buckets.get(`${kind}:${key}`);
  return !!b && b.until > Date.now() && b.n >= LIMITS[kind].max;
};
const clearHits = (kind, key) => buckets.delete(`${kind}:${key}`);
export const resetUserLimits = () => buckets.clear();

const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

const publicUser = (u) => ({ name: u.name, email: u.email, phone: u.phone, saved: u.saved || [], createdAt: u.createdAt });

// POST /api/property150/users/register  { name, email, phone, password }
export const register = async (req, res) => {
  try {
    const b = req.body || {};
    if (str(b.website, 200)) return res.status(400).json({ message: "Could not create the account" }); // honeypot
    const name = str(b.name, 100);
    const email = str(b.email, 120).toLowerCase();
    const phone = normalisePhone(b.phone);
    const password = typeof b.password === "string" ? b.password : "";
    if (!name) return res.status(400).json({ message: "Please enter your name" });
    if (!EMAIL_RE.test(email)) return res.status(400).json({ message: "Please enter a valid email" });
    if (!phone) return res.status(400).json({ message: "Please enter a valid 10-digit mobile number" });
    if (password.length < MIN_PASSWORD || password.length > 200)
      return res.status(400).json({ message: `The password must be at least ${MIN_PASSWORD} characters` });
    if (hit("register", ipOf(req))) return res.status(429).json({ message: "Too many accounts from this network. Please try again later." });

    if (await Property150User.exists({ email }))
      return res.status(409).json({ message: "An account with this email already exists. Please log in." });

    const user = await Property150User.create({ name, email, phone, passwordHash: await bcrypt.hash(password, 12) });

    // a new account is a lead too
    try {
      const lead = await Property150Lead.create({
        source: "register",
        name,
        phone,
        email,
        message: "Created an account on the website",
        page: str(b.page, 300),
        ip: ipOf(req),
        userAgent: str(req.headers["user-agent"], 300),
      });
      try {
        await sendLeadMail(lead, await getLeadRecipients());
        lead.mailed = true;
      } catch (err) {
        lead.mailError = String(err?.message || err).slice(0, 300);
      }
      await lead.save();
    } catch (err) {
      console.error("Property150 register lead error:", err?.message || err);
    }

    res.status(201).json({ token: signUserToken(user), user: publicUser(user) });
  } catch (err) {
    if (err?.code === 11000) return res.status(409).json({ message: "An account with this email already exists. Please log in." });
    console.error("Property150 register error:", err?.message || err);
    res.status(500).json({ message: "Server error" });
  }
};

// POST /api/property150/users/login  { email, password }
export const login = async (req, res) => {
  try {
    const email = str(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === "string" ? req.body.password.slice(0, 200) : "";
    if (!email || !password) return res.status(400).json({ message: "Enter your email and password" });
    const ip = ipOf(req);
    if (isBlocked("login", ip) || isBlocked("login", email))
      return res.status(429).json({ message: "Too many wrong tries. Please wait 15 minutes and try again." });

    const user = await Property150User.findOne({ email });
    const ok = await bcrypt.compare(password, user?.passwordHash || DUMMY_HASH);
    if (!user || !ok || !user.active) {
      hit("login", ip);
      hit("login", email);
      return res.status(401).json({ message: "Wrong email or password" });
    }
    clearHits("login", email);
    user.lastLoginAt = new Date();
    await user.save();
    res.json({ token: signUserToken(user), user: publicUser(user) });
  } catch (err) {
    console.error("Property150 user login error:", err?.message || err);
    res.status(500).json({ message: "Server error" });
  }
};

// GET /api/property150/users/me
export const me = (req, res) => res.json({ user: publicUser(req.property150User) });

// PUT /api/property150/users/me  { name, phone }
export const updateMe = async (req, res) => {
  try {
    const u = req.property150User;
    const b = req.body || {};
    if ("name" in b) {
      const name = str(b.name, 100);
      if (!name) return res.status(400).json({ message: "Please enter your name" });
      u.name = name;
    }
    if ("phone" in b) {
      const phone = normalisePhone(b.phone);
      if (!phone) return res.status(400).json({ message: "Please enter a valid 10-digit mobile number" });
      u.phone = phone;
    }
    await u.save();
    res.json({ user: publicUser(u) });
  } catch (err) {
    console.error("Property150 user update error:", err?.message || err);
    res.status(500).json({ message: "Server error" });
  }
};

// POST /api/property150/users/password  { currentPassword, newPassword }
export const changePassword = async (req, res) => {
  try {
    const u = req.property150User;
    const current = String(req.body?.currentPassword || "");
    const next = String(req.body?.newPassword || "");
    if (next.length < MIN_PASSWORD || next.length > 200)
      return res.status(400).json({ message: `The new password must be at least ${MIN_PASSWORD} characters` });
    if (!(await bcrypt.compare(current, u.passwordHash))) return res.status(400).json({ message: "The current password is wrong" });
    u.passwordHash = await bcrypt.hash(next, 12);
    u.passwordVersion = (u.passwordVersion || 1) + 1;
    await u.save();
    res.json({ ok: true, token: signUserToken(u) });
  } catch (err) {
    console.error("Property150 user password error:", err?.message || err);
    res.status(500).json({ message: "Server error" });
  }
};

// POST /api/property150/users/forgot  { email }  -> always the same reply
export const forgotPassword = async (req, res) => {
  const reply = () =>
    res.json({ ok: true, message: "If an account exists for this email, we have sent a link to reset the password. Please check your inbox and spam folder." });
  try {
    const email = str(req.body?.email, 120).toLowerCase();
    if (!EMAIL_RE.test(email)) return res.status(400).json({ message: "Please enter a valid email" });
    if (hit("forgot", ipOf(req)) || hit("forgot", email)) return res.status(429).json({ message: "Too many requests. Please try again later." });

    const user = await Property150User.findOne({ email, active: true });
    if (!user) return reply();
    const token = crypto.randomBytes(32).toString("hex");
    user.resetTokenHash = hashToken(token);
    user.resetTokenExpires = new Date(Date.now() + RESET_MINUTES * 60 * 1000);
    await user.save();

    const link = `${SITE_URL()}/reset-password?token=${token}`;
    try {
      await sendSiteMail({
        to: user.email,
        subject: "Reset your Property150Noida.com password",
        text: `Hi ${user.name},\n\nTo set a new password for your Property150Noida.com account, open this link within ${RESET_MINUTES} minutes:\n${link}\n\nIf you did not ask for this, you can ignore this email.\n\nProperty150Noida.com`,
        html: `<p>Hi ${user.name.replace(/[&<>"']/g, "")},</p><p>To set a new password for your Property150Noida.com account, open this link within ${RESET_MINUTES} minutes:</p><p><a href="${link}">Reset my password</a></p><p>If you did not ask for this, you can ignore this email.</p><p>Property150Noida.com</p>`,
      });
    } catch (err) {
      console.error("Property150 reset mail failed:", err?.message || err);
    }
    reply();
  } catch (err) {
    console.error("Property150 forgot error:", err?.message || err);
    res.status(500).json({ message: "Server error" });
  }
};

// POST /api/property150/users/reset  { token, password }
export const resetPassword = async (req, res) => {
  try {
    const token = str(req.body?.token, 200);
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!/^[a-f0-9]{64}$/.test(token)) return res.status(400).json({ message: "This reset link is not valid. Please ask for a new one." });
    if (password.length < MIN_PASSWORD || password.length > 200)
      return res.status(400).json({ message: `The password must be at least ${MIN_PASSWORD} characters` });
    const user = await Property150User.findOne({ resetTokenHash: hashToken(token), resetTokenExpires: { $gt: new Date() }, active: true });
    if (!user) return res.status(400).json({ message: "This reset link has expired or was already used. Please ask for a new one." });
    user.passwordHash = await bcrypt.hash(password, 12);
    user.passwordVersion = (user.passwordVersion || 1) + 1;
    user.resetTokenHash = undefined;
    user.resetTokenExpires = undefined;
    await user.save();
    clearHits("login", user.email);
    res.json({ ok: true, token: signUserToken(user), user: publicUser(user) });
  } catch (err) {
    console.error("Property150 reset error:", err?.message || err);
    res.status(500).json({ message: "Server error" });
  }
};

// PUT /api/property150/users/saved/:slug  and  DELETE ...
export const saveProject = async (req, res) => {
  try {
    const slug = String(req.params.slug || "").toLowerCase();
    if (!SLUG_RE.test(slug)) return res.status(400).json({ message: "Unknown project" });
    const u = req.property150User;
    if (req.method === "DELETE") u.saved = u.saved.filter((s) => s !== slug);
    else if (!u.saved.includes(slug)) {
      if (u.saved.length >= MAX_SAVED) return res.status(400).json({ message: `You can save up to ${MAX_SAVED} projects` });
      u.saved.push(slug);
    }
    await u.save();
    res.json({ saved: u.saved });
  } catch (err) {
    console.error("Property150 save error:", err?.message || err);
    res.status(500).json({ message: "Server error" });
  }
};

// GET /api/property150/admin/users (admin)
export const listUsers = async (req, res) => {
  try {
    const users = await Property150User.find()
      .sort({ createdAt: -1 })
      .limit(2000)
      .select("name email phone saved active createdAt lastLoginAt")
      .lean();
    res.json({ users });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};
