// Create the first Brandsdoor CRM admin login, or reset an existing login's password (and make it an active Admin).
// After that, the admin makes everyone else's logins in the CRM's /admin panel.
// Usage: node scripts/createBrandsdoorCrmAdmin.js <loginId> <password> <mobile> [name]
//   node scripts/createBrandsdoorCrmAdmin.js admin "<password>" 98XXXXXXXX "CRM Admin"
// The login OTP is sent to <mobile>.
import bcrypt from "bcrypt";
import { hrConnections } from "../config/hrDb.js";
import { BrandsdoorCrmUser } from "../models/crm/BrandsdoorCrmUser.js";
import { mobileOf } from "../controllers/brandsdoorCrmAuthController.js";

const [loginIdArg, password, mobileArg, ...nameParts] = process.argv.slice(2);
const loginId = String(loginIdArg || "").toLowerCase().trim();
const phone = mobileOf(mobileArg);
if (!loginId || !password || !mobileArg) {
    console.error('Usage: node scripts/createBrandsdoorCrmAdmin.js <loginId> <password> <mobile> [name]');
    process.exit(1);
}
if (!/^[a-z0-9._@-]{3,40}$/.test(loginId)) { console.error("Login ID: 3–40 characters, letters, numbers, . _ - @"); process.exit(1); }
if (password.length < 8) { console.error("Password must be at least 8 characters"); process.exit(1); }
if (!phone) { console.error("Mobile must be a 10-digit Indian mobile number"); process.exit(1); }

const conn = hrConnections.brandsdoor;
try {
    await conn.asPromise();
    const hash = await bcrypt.hash(password, 10);
    const existing = await BrandsdoorCrmUser.findOne({ loginId });
    if (existing) {
        Object.assign(existing, { password:hash, phone, role:"Admin", active:true, failedLogins:0, lockedUntil:null });
        if (nameParts.length) existing.name = nameParts.join(" ");
        await existing.save();
        console.log(`Reset Brandsdoor CRM login "${loginId}" (Admin, OTP to XXXXXX${phone.slice(-4)}) in database ${conn.name}`);
    } else {
        await BrandsdoorCrmUser.create({ loginId, password:hash, phone, name:nameParts.join(" ") || "CRM Admin", role:"Admin" });
        console.log(`Created Brandsdoor CRM admin "${loginId}" (OTP to XXXXXX${phone.slice(-4)}) in database ${conn.name}`);
    }
} catch (err) {
    console.error("Failed:", err.message);
    process.exitCode = 1;
} finally {
    await Promise.all(Object.values(hrConnections).map((c) => c.close().catch(() => {})));
    process.exit();
}
