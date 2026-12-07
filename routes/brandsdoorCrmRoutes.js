import { tenantRouter } from "../config/hrTenant.js";
import {
    crmLogin, crmVerifyOtp, crmResendOtp, crmLogout, requireCrmLogin, requireCrmAdmin, crmMe, crmChangePassword, crmTeam,
    listCrmUsers, createCrmUser, updateCrmUser, deleteCrmUser,
} from "../controllers/brandsdoorCrmAuthController.js";
import { getCrmData, createCrmRecords, updateCrmRecords, deleteCrmRecords, updateCrmCompany, importCrmData } from "../controllers/hrCrmController.js";
import { BrandsdoorCrmUser } from "../models/crm/BrandsdoorCrmUser.js";

// Brandsdoor CRM (brandsdoor_crm app), mounted at /api/brandsdoor-crm in the Brandsdoor company scope,
// so all CRM data goes to Brandsdoor's database. Logins are the CRM's own, made in its /admin panel.
const router = tenantRouter();

router.post("/auth/login", crmLogin);
router.post("/auth/verify-otp", crmVerifyOtp);
router.post("/auth/resend-otp", crmResendOtp);
router.post("/auth/logout", crmLogout);

router.use(requireCrmLogin);

router.get("/auth/me", crmMe);
router.put("/auth/password", crmChangePassword);
router.get("/crm/team", crmTeam);

// admin panel: CRM logins
router.get("/admin/users", requireCrmAdmin, listCrmUsers);
router.post("/admin/users", requireCrmAdmin, createCrmUser);
router.put("/admin/users/:id", requireCrmAdmin, updateCrmUser);
router.delete("/admin/users/:id", requireCrmAdmin, deleteCrmUser);

// CRM data (same handlers as IndiaDeals CRM; req.crm comes from requireCrmLogin)
router.get("/crm/data", getCrmData);
router.post("/crm/import", async (req, res, next) => {
    req.crmTeamIds = (await BrandsdoorCrmUser.find({}, { _id:1 }).lean()).map((u) => String(u._id));
    next();
}, importCrmData);
router.put("/crm/company", updateCrmCompany);
router.post("/crm/data/:col", createCrmRecords);
router.patch("/crm/data/:col", updateCrmRecords);
router.patch("/crm/data/:col/:id", updateCrmRecords);
router.delete("/crm/data/:col", deleteCrmRecords);
router.delete("/crm/data/:col/:id", deleteCrmRecords);

export default router;
