import { AsyncLocalStorage } from "node:async_hooks";
import express from "express";

// One HR backend serves several companies, each with its own database, login cookie and name:
//   /api/hr            -> IndiaDeals  (indiadeals_hr app)
//   /api/hr-brandsdoor -> Brandsdoor  (brandsdoor_hr app, database "hr_brandsdoor")
// The company of the current request is kept in AsyncLocalStorage, and every HR model
// (config/hrDb.js) reads and writes that company's database. Code with no request behind it
// (scripts, the property portal's CRM lead push) works on IndiaDeals unless it says otherwise.

export const TENANTS = {
    indiadeals: {
        key: "indiadeals",
        company: "IndiaDeals",
        cookie: "hr_token",
        orgUsername: () => process.env.HR_ORG_USERNAME || "Indiadeals",
        docsPrefix: "hr-documents",
        crmTagline: "Real Estate Advisory",
        // the HR admin must sign in with an OTP (to the mobile on the admin login)
        adminOtp: true,
    },
    // Brandsdoor CRM (brandsdoor_crm app) also lives here, so its leads are in "hr_brandsdoor" too
    brandsdoor: {
        key: "brandsdoor",
        company: "Brandsdoor",
        cookie: "hr_bd_token",
        orgUsername: () => process.env.HR_BRANDSDOOR_ORG_USERNAME || "Brandsdoor",
        docsPrefix: "hr-documents/brandsdoor",
        crmTagline: "Your Digital Friend",
    },
};
export const DEFAULT_TENANT = "indiadeals";

const store = new AsyncLocalStorage();

export const currentTenant = () => store.getStore() || DEFAULT_TENANT;
export const tenantInfo = () => TENANTS[currentTenant()];

// Run fn as company `tenant` (scripts, tests)
export const runAsTenant = (tenant, fn) => {
    if (!TENANTS[tenant]) throw new Error(`Unknown HR company "${tenant}"`);
    return store.run(tenant, fn);
};

// Express middleware for a mount point: everything under it belongs to `tenant`
export const tenantScope = (tenant) => {
    if (!TENANTS[tenant]) throw new Error(`Unknown HR company "${tenant}"`);
    return (req, res, next) => {
        req.hrTenant = tenant;
        store.run(tenant, () => next());
    };
};

// Re-enter the request's company before each handler. A handler reached through a callback
// (multer, streams) would otherwise lose the context and fall back to the default company.
const wrap = (fn) => {
    if (typeof fn !== "function") return Array.isArray(fn) ? fn.map(wrap) : fn;
    if (fn.length === 4) return (err, req, res, next) => store.run(req.hrTenant || DEFAULT_TENANT, () => fn(err, req, res, next));
    return (req, res, next) => store.run(req.hrTenant || DEFAULT_TENANT, () => fn(req, res, next));
};

// express.Router() whose handlers always run in the request's company
export const tenantRouter = () => {
    const router = express.Router();
    for (const method of ["use", "all", "get", "post", "put", "patch", "delete"]) {
        const original = router[method].bind(router);
        router[method] = (...args) => original(...args.map(wrap));
    }
    return router;
};
