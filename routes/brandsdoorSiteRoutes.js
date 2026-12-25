import express from "express";
import multer from "multer";
import { login, changePassword, requireBrandsdoorAdmin } from "../controllers/brandsdoorSiteAuthController.js";
import {
  listBlogs, getBlog, listFaqs,
  adminBlogs, adminFaqs, orderFaqs, uploadImage,
} from "../controllers/brandsdoorSiteController.js";

// The Brands Door marketing website: blogs + FAQs, and its admin panel (/admin on the website).
const router = express.Router();

// public (the website reads these)
router.get("/blogs", listBlogs);
router.get("/blogs/:slug", getBlog);
router.get("/faqs", listFaqs);

router.post("/admin/login", login);

const admin = express.Router();
admin.use(requireBrandsdoorAdmin);

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) =>
    /^image\/(jpeg|png|webp|avif|gif)$/.test(file.mimetype)
      ? cb(null, true)
      : cb(new Error("Only JPG, PNG, WEBP, AVIF or GIF images are allowed")),
}).single("image");

admin.post("/password", changePassword);
admin.put("/faq-order", orderFaqs);
for (const [path, c] of [["/blogs", adminBlogs], ["/faqs", adminFaqs]]) {
  admin.get(path, c.list);
  admin.post(path, c.create);
  admin.put(`${path}/:id`, c.update);
  admin.delete(`${path}/:id`, c.remove);
}
admin.post(
  "/upload",
  (req, res, next) =>
    imageUpload(req, res, (err) => {
      if (!err) return next();
      res.status(400).json({ message: err.code === "LIMIT_FILE_SIZE" ? "The image is larger than 10 MB" : err.message });
    }),
  uploadImage
);

router.use("/admin", admin);

export default router;
