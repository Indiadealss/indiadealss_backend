import mongoose from "mongoose";
import Property150Admin from "../models/Property150Admin.js";
import { verifyAdminToken } from "../utils/property150AdminToken.js";

// Lets a request through only with a valid Property150 admin login
// ("Authorization: Bearer <token>" from POST /api/property150/admin/login).
const requireProperty150Admin = async (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return res.status(401).json({ message: "Please log in" });

  let payload;
  try {
    payload = verifyAdminToken(token);
  } catch {
    return res.status(401).json({ message: "Your login has expired. Please log in again." });
  }
  try {
    if (!mongoose.isValidObjectId(payload.sub)) return res.status(401).json({ message: "Please log in" });
    const admin = await Property150Admin.findById(payload.sub).select("-passwordHash").lean();
    if (!admin || !admin.active || admin.passwordVersion !== payload.pv)
      return res.status(401).json({ message: "Your login has expired. Please log in again." });
    req.property150Admin = admin;
    req.user = { id: String(admin._id), email: admin.email }; // for createdBy / updatedBy
    next();
  } catch (err) {
    console.error("Property150 admin auth error:", err?.message || err);
    res.status(500).json({ message: "Server error" });
  }
};

export default requireProperty150Admin;
