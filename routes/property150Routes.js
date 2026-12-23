import express from "express";
import multer from "multer";
import property150Auth from "../middleware/property150Auth.js";
import adminMiddleware from "../middleware/adminMiddleware.js";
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

// admin panel: a logged-in portal admin (role "admin")
const admin = express.Router();
admin.use(property150Auth, adminMiddleware);

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 10 },
  fileFilter: (req, file, cb) =>
    /^image\/(jpeg|png|webp|avif|gif)$/.test(file.mimetype)
      ? cb(null, true)
      : cb(new Error("Only JPG, PNG, WEBP, AVIF or GIF images are allowed")),
});

admin.get("/me", adminMe);
admin.get("/projects", listAdminProjects);
admin.get("/projects/:id", getAdminProject);
admin.post("/projects", createProject);
admin.put("/projects/:id", updateProject);
admin.delete("/projects/:id", deleteProject);
admin.get("/leads", listLeads);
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
