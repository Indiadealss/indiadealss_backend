import mongoose from "mongoose";
import hrDB from "../../config/hrDb.js";
import { hrToJSON } from "./toJSON.js";

// Candidate offer letters (HR admin only). Each prints on the company letterhead with seal and signature.
export const OFFER_STATUSES = ["Draft", "Sent", "Accepted", "Declined", "Joined"];
export const OFFER_FIELDS = [
    "salutation", "name", "phone", "email", "designation", "department", "joiningDate", "workLocation", "salary",
    "workingDays", "workingHours", "probation", "revenueTarget", "letterDate", "terms", "signatoryName", "signatoryDesignation",
];
// the master: values every new offer letter starts with
export const DEFAULT_FIELDS = ["department", "workLocation", "workingDays", "workingHours", "probation", "signatoryName", "signatoryDesignation", "terms"];

const str = { type:String, trim:true, default:"" };

const hrOfferSchema = new mongoose.Schema({
    ...Object.fromEntries(OFFER_FIELDS.map((k) => [k, str])),
    name:{ type:String, trim:true, required:true },
    designation:{ type:String, trim:true, required:true },
    status:{ type:String, enum:OFFER_STATUSES, default:"Draft" },
    createdBy:{ type:String, default:"" },
    emailedAt:{ type:Date, default:null }, // last time the letter was emailed to the candidate
},{timestamps:true});
hrOfferSchema.index({ createdAt:-1 });
hrOfferSchema.set("toJSON", hrToJSON);

// one document, key "company": the letter defaults (master)
const hrOfferDefaultsSchema = new mongoose.Schema({
    key:{ type:String, required:true, unique:true, default:"company" },
    ...Object.fromEntries(DEFAULT_FIELDS.map((k) => [k, { type:String, default:"" }])),
},{timestamps:true});

export const HrOffer = hrDB.model("HrOffer", hrOfferSchema);
export const HrOfferDefaults = hrDB.model("HrOfferDefaults", hrOfferDefaultsSchema);
