import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";
import approverMiddleware from "../middleware/approverMiddleware.js";
import {
  getAdminStats,
  getAdminProperties,
  exportAdminProperties,
  updateAdminPropertyStatus,
  deleteAdminProperty,
  getAdminLeads,
  getAdminUsers,
  updateAdminUserRole,
} from "../controllers/adminController.js";

const router = express.Router();

// every lead: the approver mobiles (utils/approverAccess.js) and admins
router.get("/leads", authMiddleware, approverMiddleware({ allowAdmin: true }), getAdminLeads);

// everything below requires a logged-in admin
router.use(authMiddleware, adminMiddleware);

router.get("/stats", getAdminStats);

router.get("/properties", getAdminProperties);
router.get("/properties/export", exportAdminProperties);
router.put("/properties/:id/status", updateAdminPropertyStatus);
router.delete("/properties/:id", deleteAdminProperty);

router.get("/users", getAdminUsers);
router.put("/users/:id/role", updateAdminUserRole);

export default router;
