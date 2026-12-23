// Create a Property150Noida.com admin-panel account, or reset its password.
// These accounts are separate from the portal's users.
//
//   node scripts/createProperty150Admin.js --email you@example.com [--name "Your Name"]
//   node scripts/createProperty150Admin.js --email you@example.com --reset
//
// The password is taken from the P150_ADMIN_PASSWORD environment variable if
// set; otherwise a strong one is generated and printed once. Change it after
// logging in (Admin panel > Account). Uses MONGO_URI from .env unless
// MONGO_URI is set in the shell.
import crypto from "node:crypto";
import dotenv from "dotenv";
import mongoose from "mongoose";
import bcrypt from "bcrypt";
import Property150Admin from "../models/Property150Admin.js";

dotenv.config();
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
};
const email = String(arg("--email") || "").trim().toLowerCase();
const name = arg("--name") || "";
const reset = process.argv.includes("--reset");
if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
  console.error("Give a valid --email");
  process.exit(1);
}

const given = process.env.P150_ADMIN_PASSWORD;
if (given !== undefined && given.length < 8) {
  console.error("P150_ADMIN_PASSWORD must be at least 8 characters");
  process.exit(1);
}
const password = given || crypto.randomBytes(12).toString("base64url");

await mongoose.connect(process.env.MONGO_URI);
console.log(`Database: ${mongoose.connection.db.databaseName}`);
const existing = await Property150Admin.findOne({ email });
const passwordHash = await bcrypt.hash(password, 12);

if (existing && !reset) {
  console.error(`${email} already exists. Add --reset to give it a new password.`);
  await mongoose.disconnect();
  process.exit(1);
}
if (existing) {
  existing.passwordHash = passwordHash;
  existing.passwordVersion = (existing.passwordVersion || 1) + 1;
  existing.active = true;
  if (name) existing.name = name;
  await existing.save();
  console.log(`Password reset for ${email}.`);
} else {
  if (reset) console.log(`${email} did not exist; creating it.`);
  await Property150Admin.create({ email, name, passwordHash });
  console.log(`Admin created: ${email}`);
}
if (!given) console.log(`Password: ${password}\n(Shown only now. Change it after logging in.)`);
await mongoose.disconnect();
