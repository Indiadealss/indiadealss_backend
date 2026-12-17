import User from "../models/User.js";
import { isApprover } from "../utils/approverAccess.js";
import { isAdminUser } from "../utils/adminAccess.js";

// Must run after authMiddleware so req.user is populated.
// The mobile is read from the database, not the token, so it can't be spoofed.
// approverMiddleware()                    -> only the approver mobiles
// approverMiddleware({ allowAdmin: true }) -> approver mobiles or any admin
const approverMiddleware = ({ allowAdmin = false } = {}) => async (req, res, next) => {
  try {
    const userId = req.user?.user_id || req.user?.id;
    if (!userId) return res.status(401).json({ message: "Unauthorized" });

    const user = await User.findById(userId).select("mobile role you_are");
    if (isApprover(user?.mobile) || (allowAdmin && isAdminUser(user))) return next();

    return res.status(403).json({ message: "This account is not allowed to do this" });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

export default approverMiddleware;
