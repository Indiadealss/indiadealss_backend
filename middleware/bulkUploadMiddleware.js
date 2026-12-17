import User from "../models/User.js";
import { canSeeAllBulkUploads } from "../utils/bulkUploadAccess.js";

// Must run after authMiddleware so req.user is populated.
// Every logged-in user may bulk upload projects. The user (and their mobile) is read
// from the database, not the token, so "see all uploads" access can't be spoofed.
const bulkUploadMiddleware = async (req, res, next) => {
  try {
    const userId = req.user?.user_id || req.user?.id;
    if (!userId) return res.status(401).json({ message: "Unauthorized" });

    const user = await User.findById(userId).select("mobile");
    if (!user) return res.status(401).json({ message: "Unauthorized" });

    req.bulkUser = user;
    req.bulkSeeAll = canSeeAllBulkUploads(user.mobile);
    next();
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

export default bulkUploadMiddleware;
