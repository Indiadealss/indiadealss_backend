import { CrmModels, CrmCompany } from "../models/hr/HrCrm.js";
import { currentTenant } from "../config/hrTenant.js";

// Every CRM lead gets a simple serial number, `leadNo`: 1, 2, 3 ... (the CRM shows it as 01).
// The record's own `id` stays as it is: visits, tasks, activities and clients link to the lead with it.
// The counter lives in the company's database (CrmCompany, key "leadNo"), so IndiaDeals and Brandsdoor count separately,
// and numbers are taken with an atomic $inc: two people adding leads at the same time never get the same number.

const KEY = "leadNo";

const highest = async () => (await CrmModels.leads.findOne({ leadNo: { $type: "number" } }, { leadNo: 1 }).sort({ leadNo: -1 }).lean())?.leadNo || 0;

// keep the counter at or above the highest number in use (first run, or after a backup import)
export const syncLeadCounter = async () => {
    const max = await highest();
    try {
        await CrmCompany.updateOne({ key: KEY }, { $max: { "data.seq": max } }, { upsert: true, setDefaultsOnInsert: false });
    } catch (err) {
        if (err.code !== 11000) throw err; // two first runs at once: the other one made the counter
        await CrmCompany.updateOne({ key: KEY }, { $max: { "data.seq": max } });
    }
};

const ready = new Set(); // tenants whose counter has been checked since the server started

// reserve n numbers; returns the first one
export const reserveLeadNos = async (n = 1) => {
    const tenantKey = currentTenant();
    if (!ready.has(tenantKey)) { await syncLeadCounter(); ready.add(tenantKey); }
    const doc = await CrmCompany.findOneAndUpdate({ key: KEY }, { $inc: { "data.seq": n } }, { new: true, upsert: true, setDefaultsOnInsert: false }).lean();
    return doc.data.seq - n + 1;
};

/* ---------------- deleted (inactive) leads ----------------
   A lead is never removed from the database. "Delete" in the CRM sets active: false (with deletedAt / deletedBy),
   and from then on the CRM shows it to nobody, admin included, together with its timeline, visits, tasks and deals.
   The CRM cannot change `active`: a lead comes back only by setting active: true in the database itself.
   `active` and `leadNo` are the first fields of every lead document, so they are the first columns in the database. */

// leads the CRM may show
export const LIVE_LEAD = { active: { $ne: false } };
// record ids of the deleted leads
export const hiddenLeadIds = () => CrmModels.leads.distinct("id", { active: false });

// a new lead document, with active and leadNo first
export const leadDoc = (leadNo, rest) => ({ active: true, leadNo, ...rest });

// Leads made before serial numbers / the active flag: give them a number (oldest first) and active: true,
// and rewrite each so those two come first. A lead changed meanwhile is left for the next run.
export const numberMissingLeads = async () => {
    const todo = await CrmModels.leads.find({ $or: [{ leadNo: { $not: { $type: "number" } } }, { active: { $exists: false } }] })
        .sort({ createdAt: 1, _id: 1 }).lean();
    if (!todo.length) return 0;
    const need = todo.filter((l) => !Number.isFinite(l.leadNo)).length;
    let next = need ? await reserveLeadNos(need) : 0;
    const ops = todo.map(({ _id, active, leadNo, ...rest }) => ({
        replaceOne: {
            filter: { _id, active: active ?? null, leadNo: leadNo ?? null, updatedAt: rest.updatedAt ?? null },
            replacement: { active: active !== false, leadNo: Number.isFinite(leadNo) ? leadNo : next++, ...rest },
        },
    }));
    for (let i = 0; i < ops.length; i += 1000) await CrmModels.leads.bulkWrite(ops.slice(i, i + 1000), { ordered: false });
    return todo.length;
};

// for messages: 01, 02 ... 123 (falls back to the record id for a lead without a number)
export const leadNoText = (lead) => (Number.isFinite(lead?.leadNo) ? String(lead.leadNo).padStart(2, "0") : String(lead?.id || ""));
