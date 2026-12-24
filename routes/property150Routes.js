import express from "express";
import multer from "multer";
import requireProperty150Admin from "../middleware/property150Admin.js";
import { login, changePassword } from "../controllers/property150AuthController.js";
import requireProperty150User from "../middleware/property150User.js";
import * as users from "../controllers/property150UserController.js";
import {
  listPublicProjects,
  getPublicProject,
  adminMe,
  listAdminProjects,
  getAdminProject,
  createProject,
  updateProject,
  deleteProject,
  uploadImages,
} from "../controllers/property150Controller.js";
import { createLead, listLeads } from "../controllers/property150LeadController.js";
import { getPublicSite, getAdminSite, updateAdminSite } from "../controllers/property150SiteController.js";

// Property150Noida.com: projects for the website + its admin panel.
const router = express.Router();

// public (the website reads these)
router.get("/projects", listPublicProjects);
router.get("/projects/:idOrSlug", getPublicProject);
router.get("/site", getPublicSite); // editable website content
router.post("/leads", express.json({ limit: "20kb" }), createLead); // enquiry forms -> email

// website visitors' accounts (collection property150users)
const userJson = express.json({ limit: "10kb" });
router.post("/users/register", userJson, users.register);
router.post("/users/login", userJson, users.login);
router.post("/users/forgot", userJson, users.forgotPassword);
router.post("/users/reset", userJson, users.resetPassword);
router.get("/users/me", requireProperty150User, users.me);
router.put("/users/me", requireProperty150User, userJson, users.updateMe);
router.post("/users/password", requireProperty150User, userJson, users.changePassword);
router.put("/users/saved/:slug", requireProperty150User, users.saveProject);
router.delete("/users/saved/:slug", requireProperty150User, users.saveProject);

// admin panel: its own accounts (collection property150admins), not portal users
router.post("/admin/login", express.json({ limit: "10kb" }), login);
const admin = express.Router();
admin.use(requireProperty150Admin);

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 10 },
  fileFilter: (req, file, cb) =>
    /^image\/(jpeg|png|webp|avif|gif)$/.test(file.mimetype)
      ? cb(null, true)
      : cb(new Error("Only JPG, PNG, WEBP, AVIF or GIF images are allowed")),
});

admin.get("/me", adminMe);
admin.post("/password", express.json({ limit: "10kb" }), changePassword);
admin.get("/projects", listAdminProjects);
admin.get("/projects/:id", getAdminProject);
admin.post("/projects", createProject);
admin.put("/projects/:id", updateProject);
admin.delete("/projects/:id", deleteProject);
admin.get("/leads", listLeads);
admin.get("/users", users.listUsers);
admin.get("/site", getAdminSite);
admin.put("/site", updateAdminSite);
admin.post(
  "/upload",
  (req, res, next) =>
    imageUpload.array("images", 10)(req, res, (err) =>
      err ? res.status(400).json({ message: err.message }) : next()
    ),
  uploadImages
);

router.use("/admin", admin);

export default router;
