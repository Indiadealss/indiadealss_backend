import mongoose from "mongoose";
import Property150User from "../models/Property150User.js";
import { verifyUserToken } from "../utils/property150UserToken.js";

// Lets a request through only with a valid website-visitor login
// ("Authorization: Bearer <token>" from POST /api/property150/users/login).
const requireProperty150User = async (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return res.status(401).json({ message: "Please log in" });
  let payload;
  try {
    payload = verifyUserToken(token);
  } catch {
    return res.status(401).json({ message: "Your login has expired. Please log in again." });
  }
  try {
    if (!mongoose.isValidObjectId(payload.sub)) return res.status(401).json({ message: "Please log in" });
    const user = await Property150User.findById(payload.sub);
    if (!user || !user.active || user.passwordVersion !== payload.pv)
      return res.status(401).json({ message: "Your login has expired. Please log in again." });
    req.property150User = user;
    next();
  } catch (err) {
    console.error("Property150 user auth error:", err?.message || err);
    res.status(500).json({ message: "Server error" });
  }
};

export default requireProperty150User;
