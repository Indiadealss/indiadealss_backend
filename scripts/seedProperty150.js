// Load the Property150Noida.com starter projects into the database.
//
//   node scripts/seedProperty150.js            # adds projects whose title is not there yet
//   node scripts/seedProperty150.js --dry-run  # only prints what it would add
//
// Safe to run more than once: existing projects (matched by title) are skipped,
// never overwritten. Uses MONGO_URI from .env unless MONGO_URI is set in the shell.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import Property150Project from "../models/Property150Project.js";

dotenv.config();
const dryRun = process.argv.includes("--dry-run");
const here = path.dirname(fileURLToPath(import.meta.url));
const projects = JSON.parse(fs.readFileSync(path.join(here, "data", "property150-projects.json"), "utf8"));

await mongoose.connect(process.env.MONGO_URI);
const dbName = mongoose.connection.db.databaseName;
console.log(`Database: ${dbName} | ${projects.length} projects in the seed file${dryRun ? " | DRY RUN" : ""}`);

let added = 0;
let skipped = 0;
for (const p of projects) {
  const exists = await Property150Project.exists({ title: p.title });
  if (exists) {
    skipped++;
    console.log(`  skip  ${p.title} (already there)`);
    continue;
  }
  if (!dryRun) await Property150Project.create(p);
  added++;
  console.log(`  ${dryRun ? "would add" : "added"}  ${p.title}`);
}
console.log(`Done: ${added} ${dryRun ? "to add" : "added"}, ${skipped} skipped.`);
await mongoose.disconnect();
