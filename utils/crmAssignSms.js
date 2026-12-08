import mongoose from "mongoose";
import HrEmployee from "../models/hr/HrEmployee.js";
import { currentTenant } from "../config/hrTenant.js";
import { brandsdoorLeadAssignedText, sendBrandsdoorLeadAssignedSms } from "./otpHelper.js";
import { leadNoText } from "./crmLeadNo.js";

// Brandsdoor CRM: when a lead gets assigned to someone, SMS them on the mobile from their HR record:
// "Dear <name> a lead assigned with you Lead ID: <id> <client> .please Follow Up new client. BRANDSDOOR DIGITAL SERVICES"
// Only for one lead at a time: a bulk upload or a bulk assign sends no SMS (the controller decides).
// Not sent when someone assigns a lead to themselves (an agent adding their own lead).
// Runs after the response, and a failed SMS never fails the save.
// HR_OTP_CONSOLE=true (local testing, not production) prints the SMS in the server log instead of sending it.

const isProd = process.env.NODE_ENV === "production";
// DLT variables are limited in length; keep names short
const short = (v, n = 30) => String(v || "").replace(/\s+/g, " ").trim().slice(0, n);
const mobileOf = (phone) => {
    const digits = String(phone || "").replace(/\D/g, "").slice(-10);
    return /^[6-9]\d{9}$/.test(digits) ? digits : null;
};

// leads: [{ id, leadNo, name, assignedTo }]; by: id of the person who made the change ("" for the HR admin)
export const notifyLeadsAssigned = (leads, by) => {
    if (currentTenant() !== "brandsdoor") return;
    const todo = leads.filter((l) => l.assignedTo && String(l.assignedTo) !== String(by || ""));
    if (!todo.length) return;
    (async () => {
        const ids = [...new Set(todo.map((l) => String(l.assignedTo)))].filter((id) => mongoose.isValidObjectId(id));
        const people = Object.fromEntries((await HrEmployee.find({ _id: { $in: ids } }, { name: 1, phone: 1 }).lean()).map((e) => [String(e._id), e]));
        for (const l of todo) {
            const person = people[String(l.assignedTo)];
            const mobile = mobileOf(person?.phone);
            if (!mobile) {
                console.warn(`Lead-assigned SMS skipped for lead ${l.id}: no valid mobile on the HR record of ${person?.name || l.assignedTo}`);
                continue;
            }
            const args = [mobile, short(person.name), short(leadNoText(l), 20), short(l.name)];
            try {
                if (!isProd && process.env.HR_OTP_CONSOLE === "true") console.log(`[Lead-assigned SMS] ${mobile}: ${brandsdoorLeadAssignedText(...args.slice(1))}`);
                else await sendBrandsdoorLeadAssignedSms(...args);
            } catch (err) {
                console.error(`Lead-assigned SMS failed for lead ${l.id}:`, err.message);
            }
        }
    })().catch((err) => console.error("Lead-assigned SMS:", err.message));
};
