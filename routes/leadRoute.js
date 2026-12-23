import express from "express";
import { genrateLead, genrateLeadMessage, getLead, getProjectLead } from "../controllers/leadController.js";
import multer from "multer";
import { sendEnquiryOtp, submitEnquiry } from "../controllers/enquiryController.js";



const router = express.Router();

const upload = multer();

router.post("/lead", upload.none(),genrateLead);
router.get("/getlead",getLead);
router.get("/getleadbycam",getProjectLead)
router.post("/leadmessage", upload.none(),genrateLeadMessage);

// pop-up enquiry form: OTP first, then the enquiry (see controllers/enquiryController.js)
router.post("/enquiry/send-otp", sendEnquiryOtp);
router.post("/enquiry", submitEnquiry);

export default router;