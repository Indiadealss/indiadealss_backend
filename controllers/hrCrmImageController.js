import crypto from "crypto";
import multer from "multer";
import sharp from "sharp";
import { currentTenant } from "../config/hrTenant.js";
import { docStorage, putDoc, getDoc } from "../utils/hrDocStore.js";

// CRM property photos. Uploaded from the property form, made smaller (at most 1600 px, WebP) and kept with the
// HR documents' storage: the S3 bucket when AWS keys are set, a private folder on the server otherwise.
// They are not public: the CRM shows them through GET /crm/images/:storage/:file, for signed-in CRM users only.
// A property keeps its photos as ["s3/<uuid>.webp", ...] (storage/file); the first one is the cover.

const MAX_MB = 10;
const MAX_FILES = 10;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const STORAGES = new Set(["s3", "local"]);
const FILE = /^[a-f0-9-]{36}\.webp$/;

const folder = () => `crm-images/${currentTenant()}`;

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_MB * 1024 * 1024, files: MAX_FILES },
    fileFilter: (req, file, cb) => (TYPES.has(file.mimetype) ? cb(null, true) : cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE", file.fieldname))),
}).array("images", MAX_FILES);

export const receiveCrmImages = (req, res, next) => upload(req, res, (err) => {
    if (!err) return next();
    const message = err.code === "LIMIT_FILE_SIZE" ? `Each photo must be ${MAX_MB} MB or smaller`
        : err.code === "LIMIT_FILE_COUNT" ? `Upload at most ${MAX_FILES} photos at a time`
            : err instanceof multer.MulterError ? "Upload JPG, PNG or WEBP photos" : "Upload failed";
    if (!(err instanceof multer.MulterError)) console.error(err);
    res.status(400).json({ message });
});

// POST /crm/images  (multipart, field "images")  ->  { images: ["s3/<uuid>.webp", ...] }
export const uploadCrmImages = async (req, res) => {
    try {
        const files = req.files || [];
        if (!files.length) return res.status(400).json({ message: "Choose a photo to upload" });
        const storage = docStorage();
        const images = [];
        for (const f of files) {
            let webp;
            try {
                webp = await sharp(f.buffer).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
            } catch {
                return res.status(400).json({ message: `${f.originalname || "A file"} is not a readable photo` });
            }
            const file = `${crypto.randomUUID()}.webp`;
            await putDoc(storage, `${folder()}/${file}`, webp, "image/webp");
            images.push(`${storage}/${file}`);
        }
        res.status(201).json({ images });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Couldn't save the photos" });
    }
};

// GET /crm/images/:storage/:file
export const getCrmImage = async (req, res) => {
    const { storage, file } = req.params;
    if (!STORAGES.has(storage) || !FILE.test(file)) return res.status(404).json({ message: "Photo not found" });
    try {
        const stream = await getDoc(storage, `${folder()}/${file}`);
        res.setHeader("Content-Type", "image/webp");
        // a photo never changes (a new upload gets a new name)
        res.setHeader("Cache-Control", "private, max-age=2592000, immutable");
        res.setHeader("X-Content-Type-Options", "nosniff");
        stream.on("error", () => { if (!res.headersSent) res.status(404).json({ message: "Photo not found" }); else res.end(); });
        stream.pipe(res);
    } catch (err) {
        if (err?.name === "NoSuchKey" || err?.code === "ENOENT") return res.status(404).json({ message: "Photo not found" });
        console.error(err);
        res.status(500).json({ message: "Server error" });
    }
};
