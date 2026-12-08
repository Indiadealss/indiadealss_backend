// Create (or update) an HR employee who can sign in to the CRM, with their HR login, in one go.
// Usage: node scripts/createCrmEmployee.js <employeeCode> <password> <mobile> <name> [--role=Admin] [--dept=Sales] [--company=brandsdoor]
//   --role     CRM role: Admin, Sales Manager, Sales Agent (default) or Telecaller
//   --company  indiadeals (default) or brandsdoor
// They then sign in to the CRM (and the HR portal) with: username (the company's org username) + employee code + password,
// then an OTP to <mobile>. Run it again with the same code to reset the password, mobile or role.
// The same can be done in the HR app: Employees > edit > CRM access, and set a login password.
import bcrypt from "bcrypt";
import hrDB, { hrConnections } from "../config/hrDb.js";
import HrUser, { hrOrgUsername } from "../models/hr/HrUser.js";
import HrEmployee, { CRM_ROLES } from "../models/hr/HrEmployee.js";
import { TENANTS, runAsTenant } from "../config/hrTenant.js";

const args = process.argv.slice(2);
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3).trim() : d; };
const company = opt("company", "indiadeals").toLowerCase();
const role = opt("role", "Sales Agent");
const dept = opt("dept", "Sales");
const [code, password, phone, ...nameParts] = args.filter((a) => !a.startsWith("--"));
const mobile = String(phone || "").replace(/\D/g, "").slice(-10);
const name = nameParts.join(" ").trim();

const fail = (msg) => { console.error(msg); process.exit(1); };
if (!TENANTS[company]) fail(`--company must be one of: ${Object.keys(TENANTS).join(", ")}`);
if (!CRM_ROLES.includes(role)) fail(`--role must be one of: ${CRM_ROLES.join(", ")}`);
if (!code || !password || !phone || !name) fail("Usage: node scripts/createCrmEmployee.js <employeeCode> <password> <mobile> <name> [--role=Admin] [--company=brandsdoor]");
if (password.length < 8) fail("Use a password of at least 8 characters.");
if (!/^[6-9]\d{9}$/.test(mobile)) fail("The mobile must be a 10-digit Indian mobile number (the login OTP goes there).");

await runAsTenant(company, async () => {
  try {
    await hrDB.asPromise();
    const loginCode = code.toUpperCase().trim();
    const taken = await HrUser.findOne({ employeeCode: loginCode });
    if (taken?.role === "admin") throw new Error(`Employee code ${loginCode} is the HR admin's login. Pick another code.`);

    const employee = await HrEmployee.findOneAndUpdate(
      { code: { $regex: `^${loginCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } },
      { $set: { name, phone: mobile, crmAccess: true, crmRole: role, active: true }, $setOnInsert: { code: loginCode, dept } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    if (taken && String(taken.employee) !== String(employee._id)) throw new Error(`Employee code ${loginCode} already belongs to another login.`);

    const hash = await bcrypt.hash(password, 10);
    await HrUser.findOneAndUpdate(
      { employee: employee._id },
      { $set: { name, employeeCode: loginCode, password: hash }, $setOnInsert: { username: hrOrgUsername(), role: "employee", employee: employee._id } },
      { upsert: true, setDefaultsOnInsert: true }
    );
    console.log(`CRM login ready (${TENANTS[company].company}, database ${hrDB.name}): username "${hrOrgUsername()}", employee code ${loginCode}, CRM role ${role}, OTP to XXXXXX${mobile.slice(-4)}`);
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  } finally {
    await Promise.all(Object.values(hrConnections).map((c) => c.close()));
  }
});
