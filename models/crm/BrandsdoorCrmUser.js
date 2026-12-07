import mongoose from "mongoose";
import { hrConnections } from "../../config/hrDb.js";

// Brandsdoor CRM has its own logins, separate from Brandsdoor HR. They live in Brandsdoor's database
// (hr_brandsdoor), collections "crmusers" and "crmotps". The CRM admin creates them in the CRM's /admin panel.

export const CRM_USER_ROLES = ["Admin", "Sales Manager", "Sales Agent", "Telecaller"];

const crmUserSchema = new mongoose.Schema({
    // what the person types to sign in (stored lower-case)
    loginId:{ type:String, required:true, unique:true, lowercase:true, trim:true },
    password:{ type:String, required:true },              // bcrypt hash
    name:{ type:String, required:true, trim:true },
    // 10-digit mobile the login OTP goes to
    phone:{ type:String, required:true },
    email:{ type:String, default:"", trim:true },
    role:{ type:String, enum:CRM_USER_ROLES, default:"Sales Agent" },
    target:{ type:Number, default:0 },                     // monthly sales target (₹)
    active:{ type:Boolean, default:true },
    // too many wrong passwords lock the login for a while
    failedLogins:{ type:Number, default:0 },
    lockedUntil:{ type:Date, default:null },
    lastLoginAt:{ type:Date, default:null },
}, { timestamps:true });

crmUserSchema.set("toJSON", {
    transform:(_doc, ret) => {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        delete ret.password;
        delete ret.failedLogins;
        delete ret.lockedUntil;
        return ret;
    },
});

// One pending login OTP (password already checked). MongoDB deletes it once it expires.
const crmOtpSchema = new mongoose.Schema({
    user:{ type:mongoose.Schema.Types.ObjectId, ref:"BrandsdoorCrmUser", required:true },
    codeHash:{ type:String, required:true },               // sha256 of the code, never the code
    mobile:{ type:String, required:true },
    attempts:{ type:Number, default:0 },
    sentAt:{ type:Date, default:Date.now },
    expiresAt:{ type:Date, required:true },
});
crmOtpSchema.index({ expiresAt:1 }, { expireAfterSeconds:0 });

const conn = hrConnections.brandsdoor;
export const BrandsdoorCrmUser = conn.model("BrandsdoorCrmUser", crmUserSchema, "crmusers");
export const BrandsdoorCrmOtp = conn.model("BrandsdoorCrmOtp", crmOtpSchema, "crmotps");
