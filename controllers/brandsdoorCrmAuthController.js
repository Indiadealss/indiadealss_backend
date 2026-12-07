import bcrypt from "bcrypt";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { BrandsdoorCrmUser as CrmUser, BrandsdoorCrmOtp as CrmOtp, CRM_USER_ROLES } from "../models/crm/BrandsdoorCrmUser.js";
import { CrmModels } from "../models/hr/HrCrm.js";
import { sendBrandsdoorCrmOtp } from "../utils/otpHelper.js";

// Brandsdoor CRM login (its own users, not Brandsdoor HR): login ID + password, then an OTP sent by SMS
// to the user's mobile. The session is the httpOnly cookie "bd_crm_token".
//   BD_CRM_LOGIN_OTP=off  skips the OTP step
//   HR_OTP_CONSOLE=true   prints the OTP in the server log instead of sending an SMS (local testing only)

const isProd = process.env.NODE_ENV === "production";
export const CRM_COOKIE = "bd_crm_token";
const jwtSecret = () => process.env.HR_JWT_SECRET || process.env.JWT_SECRET;
const cookieOptions = { httpOnly:true, secure:isProd, sameSite:isProd ? "none" : "lax", path:"/", maxAge:12 * 60 * 60 * 1000 };

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_RESEND_MS = 30 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const MAX_WRONG_PASSWORDS = 5;
const LOCK_MS = 15 * 60 * 1000;

const otpOn = () => process.env.BD_CRM_LOGIN_OTP !== "off";
const hashCode = (code) => crypto.createHash("sha256").update(String(code)).digest("hex");
export const mobileOf = (phone) => {
    const digits = String(phone || "").replace(/\D/g, "").slice(-10);
    return /^[6-9]\d{9}$/.test(digits) ? digits : null;
};
const maskMobile = (m) => `XXXXXX${m.slice(-4)}`;
const serverError = (res, err, where) => {
    console.error(`Brandsdoor CRM ${where}:`, err);
    res.status(500).json({ message:"Server error" });
};

async function sendLoginOtp(doc) {
    const code = String(crypto.randomInt(100000, 1000000));
    doc.codeHash = hashCode(code);
    doc.attempts = 0;
    doc.sentAt = new Date();
    doc.expiresAt = new Date(Date.now() + OTP_TTL_MS);
    await doc.save();
    if (process.env.HR_OTP_CONSOLE === "true" && !isProd) {
        console.log(`[Brandsdoor CRM login OTP] ${doc.mobile}: ${code}`);
        return;
    }
    await sendBrandsdoorCrmOtp(doc.mobile, code);
}

const startSession = async (res, user) => {
    user.lastLoginAt = new Date();
    await user.save();
    const token = jwt.sign({ bd_crm_user_id:String(user._id) }, jwtSecret(), { expiresIn:"12h" });
    res.cookie(CRM_COOKIE, token, cookieOptions);
    res.status(200).json({ user });
};

// ---------- auth ----------

export const crmLogin = async (req, res) => {
    try {
        const loginId = String(req.body?.loginId || "").toLowerCase().trim();
        const password = String(req.body?.password || "");
        if (!loginId || !password) return res.status(400).json({ message:"Login ID and password are required" });

        const user = await CrmUser.findOne({ loginId });
        if (user?.lockedUntil && user.lockedUntil > new Date()) {
            const mins = Math.ceil((user.lockedUntil - Date.now()) / 60000);
            return res.status(429).json({ message:`Too many wrong passwords. Try again in ${mins} minute${mins > 1 ? "s" : ""}.` });
        }
        const match = user && await bcrypt.compare(password, user.password);
        if (!match) {
            if (user) {
                user.failedLogins += 1;
                if (user.failedLogins >= MAX_WRONG_PASSWORDS) { user.failedLogins = 0; user.lockedUntil = new Date(Date.now() + LOCK_MS); }
                await user.save();
            }
            return res.status(400).json({ message:"Wrong login ID or password" });
        }
        user.failedLogins = 0;
        user.lockedUntil = null;
        if (!user.active) {
            await user.save();
            return res.status(403).json({ message:"Your CRM login is turned off. Ask the CRM admin." });
        }
        if (!otpOn()) return startSession(res, user);

        const mobile = mobileOf(user.phone);
        if (!mobile) {
            await user.save();
            return res.status(400).json({ message:"There's no valid mobile number on your login for the OTP. Ask the CRM admin to add it." });
        }
        await user.save();
        await CrmOtp.deleteMany({ user:user._id });
        const otp = new CrmOtp({ user:user._id, mobile, codeHash:"-", expiresAt:new Date() });
        try {
            await sendLoginOtp(otp);
        } catch (err) {
            await otp.deleteOne();
            console.error("Brandsdoor CRM OTP SMS failed:", err.message);
            return res.status(502).json({ message:"Couldn't send the OTP SMS. Try again in a minute." });
        }
        res.json({ otpRequired:true, challenge:String(otp._id), mobile:maskMobile(mobile), expiresIn:OTP_TTL_MS / 1000 });
    } catch (err) { serverError(res, err, "login"); }
};

export const crmVerifyOtp = async (req, res) => {
    try {
        const { challenge, otp } = req.body || {};
        if (!mongoose.isValidObjectId(challenge) || !otp) return res.status(400).json({ message:"Enter the OTP" });
        const doc = await CrmOtp.findById(challenge);
        if (!doc || doc.expiresAt < new Date()) return res.status(400).json({ message:"This OTP has expired. Sign in again." });
        if (doc.attempts >= OTP_MAX_ATTEMPTS) {
            await doc.deleteOne();
            return res.status(429).json({ message:"Too many wrong attempts. Sign in again." });
        }
        if (hashCode(String(otp).trim()) !== doc.codeHash) {
            doc.attempts += 1;
            await doc.save();
            const left = OTP_MAX_ATTEMPTS - doc.attempts;
            return res.status(400).json({ message:left ? `Wrong OTP. ${left} attempt${left > 1 ? "s" : ""} left.` : "Too many wrong attempts. Sign in again." });
        }
        await doc.deleteOne();
        const user = await CrmUser.findById(doc.user);
        if (!user || !user.active) return res.status(403).json({ message:"Your CRM login is turned off. Ask the CRM admin." });
        await startSession(res, user);
    } catch (err) { serverError(res, err, "verify OTP"); }
};

export const crmResendOtp = async (req, res) => {
    try {
        const { challenge } = req.body || {};
        if (!mongoose.isValidObjectId(challenge)) return res.status(400).json({ message:"Sign in again" });
        const doc = await CrmOtp.findById(challenge);
        if (!doc || doc.expiresAt < new Date()) return res.status(400).json({ message:"This OTP has expired. Sign in again." });
        const wait = Math.ceil((doc.sentAt.getTime() + OTP_RESEND_MS - Date.now()) / 1000);
        if (wait > 0) return res.status(429).json({ message:`Wait ${wait} seconds before asking for a new OTP` });
        try {
            await sendLoginOtp(doc);
        } catch (err) {
            console.error("Brandsdoor CRM OTP SMS failed:", err.message);
            return res.status(502).json({ message:"Couldn't send the OTP SMS. Try again in a minute." });
        }
        res.json({ message:`New OTP sent to ${maskMobile(doc.mobile)}`, expiresIn:OTP_TTL_MS / 1000 });
    } catch (err) { serverError(res, err, "resend OTP"); }
};

export const crmLogout = (req, res) => {
    const { maxAge, ...opts } = cookieOptions;
    res.clearCookie(CRM_COOKIE, opts);
    res.json({ message:"Logged out" });
};

// Signed-in CRM user. Sets req.crmUser and req.crm = { me, role, admin, seeAll } (what hrCrmController uses).
export const requireCrmLogin = async (req, res, next) => {
    const token = req.cookies?.[CRM_COOKIE];
    if (!token) return res.status(401).json({ message:"Unauthorized" });
    try {
        const payload = jwt.verify(token, jwtSecret());
        const user = payload.bd_crm_user_id && await CrmUser.findById(payload.bd_crm_user_id);
        if (!user) return res.status(401).json({ message:"Unauthorized" });
        if (!user.active) return res.status(401).json({ message:"Your CRM login is turned off" });
        req.crmUser = user;
        const role = user.role;
        req.crm = { me:String(user._id), role, admin:role === "Admin", seeAll:role === "Admin" || role === "Sales Manager" };
        next();
    } catch {
        res.status(401).json({ message:"Unauthorized" });
    }
};

export const requireCrmAdmin = (req, res, next) => {
    if (!req.crm?.admin) return res.status(403).json({ message:"Only the CRM admin can do this" });
    next();
};

export const crmMe = (req, res) => res.json({ user:req.crmUser });

// Anyone signed in changes their own password
export const crmChangePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body || {};
        if (!(await bcrypt.compare(String(currentPassword || ""), req.crmUser.password))) return res.status(400).json({ message:"Current password is wrong" });
        if (String(newPassword || "").length < 8) return res.status(400).json({ message:"New password must be at least 8 characters" });
        req.crmUser.password = await bcrypt.hash(String(newPassword), 10);
        await req.crmUser.save();
        res.json({ message:"Password changed" });
    } catch (err) { serverError(res, err, "change password"); }
};

// The team (everyone with a CRM login), in the shape the CRM app uses
export const crmTeam = async (req, res) => {
    try {
        const users = await CrmUser.find().sort({ name:1 });
        res.json({ team:users.map((u) => ({ id:String(u._id), code:u.loginId, name:u.name, email:u.email, phone:u.phone, role:u.role, target:u.target || 0, active:u.active, createdAt:u.createdAt })) });
    } catch (err) { serverError(res, err, "team"); }
};

// ---------- admin panel: CRM logins ----------

const LOGIN_ID = /^[a-z0-9._@-]{3,40}$/;

// Validated fields from the admin form; password only when given
const readUser = async (b, isNew) => {
    const out = {};
    if (isNew || b.name !== undefined) {
        out.name = String(b.name || "").trim();
        if (!out.name) return { error:"Name is required" };
    }
    if (isNew || b.loginId !== undefined) {
        out.loginId = String(b.loginId || "").toLowerCase().trim();
        if (!LOGIN_ID.test(out.loginId)) return { error:"Login ID must be 3–40 characters: letters, numbers, . _ - @" };
    }
    if (isNew || b.phone !== undefined) {
        out.phone = mobileOf(b.phone);
        if (!out.phone) return { error:"Enter a valid 10-digit mobile number (the login OTP goes here)" };
    }
    if (b.email !== undefined) out.email = String(b.email || "").trim();
    if (b.role !== undefined) {
        if (!CRM_USER_ROLES.includes(b.role)) return { error:"Unknown role" };
        out.role = b.role;
    }
    if (b.target !== undefined) out.target = Math.max(0, Number(b.target) || 0);
    if (b.active !== undefined) out.active = !!b.active;
    if (isNew || (b.password !== undefined && b.password !== "")) {
        const pw = String(b.password || "");
        if (pw.length < 8) return { error:"Password must be at least 8 characters" };
        out.password = await bcrypt.hash(pw, 10);
        out.failedLogins = 0;
        out.lockedUntil = null;
    }
    return { data:out };
};

export const listCrmUsers = async (req, res) => {
    try {
        res.json({ users:await CrmUser.find().sort({ role:1, name:1 }) });
    } catch (err) { serverError(res, err, "list users"); }
};

export const createCrmUser = async (req, res) => {
    try {
        const { data, error } = await readUser(req.body || {}, true);
        if (error) return res.status(400).json({ message:error });
        if (await CrmUser.exists({ loginId:data.loginId })) return res.status(409).json({ message:"This login ID is already taken" });
        const user = await CrmUser.create(data);
        res.status(201).json({ user });
    } catch (err) {
        if (err.code === 11000) return res.status(409).json({ message:"This login ID is already taken" });
        serverError(res, err, "create user");
    }
};

// at least one active Admin must remain, so the admin panel can never lock everyone out
const leavesNoAdmin = async (id, next) => {
    const user = await CrmUser.findById(id);
    if (!user || user.role !== "Admin" || !user.active) return false;
    if (next && next.role === "Admin" && next.active !== false) return false;
    return (await CrmUser.countDocuments({ role:"Admin", active:true, _id:{ $ne:id } })) === 0;
};

export const updateCrmUser = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message:"User not found" });
        const { data, error } = await readUser(req.body || {}, false);
        if (error) return res.status(400).json({ message:error });
        const current = await CrmUser.findById(req.params.id);
        if (!current) return res.status(404).json({ message:"User not found" });
        const next = { role:data.role ?? current.role, active:data.active ?? current.active };
        if (await leavesNoAdmin(req.params.id, next)) return res.status(400).json({ message:"Keep at least one active Admin" });
        if (data.loginId && data.loginId !== current.loginId && await CrmUser.exists({ loginId:data.loginId })) {
            return res.status(409).json({ message:"This login ID is already taken" });
        }
        Object.assign(current, data);
        await current.save();
        // a login that was turned off or got a new password can't use a pending OTP
        if (data.active === false || data.password) await CrmOtp.deleteMany({ user:current._id });
        res.json({ user:current });
    } catch (err) {
        if (err.code === 11000) return res.status(409).json({ message:"This login ID is already taken" });
        serverError(res, err, "update user");
    }
};

export const deleteCrmUser = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message:"User not found" });
        if (String(req.params.id) === req.crm.me) return res.status(400).json({ message:"You can't delete your own login" });
        if (await leavesNoAdmin(req.params.id, null)) return res.status(400).json({ message:"Keep at least one active Admin" });
        // a member's leads, clients, tasks and history must keep their name: such a login is only turned off
        const id = String(req.params.id);
        const used = await Promise.all([
            CrmModels.leads.exists({ assignedTo:id }),
            CrmModels.clients.exists({ assignedTo:id }),
            CrmModels.tasks.exists({ assignedTo:id }),
            CrmModels.activities.exists({ by:id }),
        ]);
        if (used.some(Boolean)) return res.status(409).json({ message:"This login has leads, clients, tasks or history in the CRM, so it can't be deleted. Turn it off instead: the data stays." });
        const r = await CrmUser.deleteOne({ _id:req.params.id });
        await CrmOtp.deleteMany({ user:req.params.id });
        if (!r.deletedCount) return res.status(404).json({ message:"User not found" });
        res.json({ deleted:1 });
    } catch (err) { serverError(res, err, "delete user"); }
};
