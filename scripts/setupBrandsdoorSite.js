// Sets up the admin panel of The Brands Door website:
//   1. creates an admin login (or, with --reset, gives it a new password)
//   2. copies the website's original blogs and FAQs into the database, only if there are none yet
//
//   node scripts/setupBrandsdoorSite.js --email you@example.com [--reset]
//
// The password comes from the BD_ADMIN_PASSWORD environment variable if set; otherwise a strong
// one is generated and printed once. Uses MONGO_URI from .env unless it is set in the shell.
import crypto from "node:crypto";
import dotenv from "dotenv";
import mongoose from "mongoose";
import bcrypt from "bcrypt";
import { BrandsdoorBlog, BrandsdoorFaq, BrandsdoorSiteAdmin } from "../models/BrandsdoorSite.js";

dotenv.config();

const BLOGS = [
  {
    title: "Mastering Instagram and Facebook Ads",
    category: "Social Media",
    date: "2025-04-14",
    image: "/Images/profile/social-media.jpg",
    alt: "Social media manager engaging followers on her phone across Instagram, Facebook, LinkedIn and YouTube for community management",
    excerpt: "How to reach the right audience on Instagram and Facebook and turn ad spend into real enquiries.",
    content: "How to reach the right audience on Instagram and Facebook and turn ad spend into real enquiries.",
  },
  {
    title: "Growth Strategies for Digital Business",
    category: "SEO",
    date: "2025-04-14",
    image: "/Images/profile/seo-sem.jpg",
    alt: "SEO specialist analysing Google search ranking, traffic, visibility and conversion growth on a monitor",
    excerpt: "Practical ways to improve your search ranking, attract the right visitors and grow online.",
    content:
      "In today's fast-paced digital landscape, growing a business online requires more than just a website and a few ads. To achieve sustainable growth, digital businesses must implement a well-rounded strategy that includes brand positioning, performance marketing, and customer retention.",
  },
];

const FAQS = [
  ["What services does The Brands Door offer?", "We offer SEO, social media marketing, Google Ads, content writing, graphic design, video editing, email and WhatsApp marketing, along with website, e-commerce, CRM and mobile app development."],
  ["How long does it take to see results?", "While some channels like paid ads offer quicker results, most strategies (like content and SEO) show steady growth within 3-6 months."],
  ["Do you work with businesses of all sizes?", "Yes! We collaborate with startups, SMEs, and enterprise-level companies across various industries."],
  ["Can I request a custom digital marketing package?", "Absolutely. We tailor our services to fit your business goals, budget, and timeline"],
  ["How do I know which service is right for me?", "During our initial consultation, we'll assess your current strategy and recommend the best path forward based on data and goals."],
  ["Do I have to sign a long-term contract?", "No. We offer flexible, month-to-month options, because we would rather earn your business than lock you in."],
];

const i = process.argv.indexOf("--email");
const email = String((i > -1 && process.argv[i + 1]) || "").trim().toLowerCase();
const reset = process.argv.includes("--reset");
const given = process.env.BD_ADMIN_PASSWORD;

if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
  console.error("Give a valid --email");
  process.exit(1);
}
if (given !== undefined && (given.length < 8 || given.length > 72)) {
  console.error("BD_ADMIN_PASSWORD must be 8 to 72 characters");
  process.exit(1);
}

await mongoose.connect(process.env.MONGO_URI);
console.log(`Database: ${mongoose.connection.db.databaseName}`);

const admin = await BrandsdoorSiteAdmin.findOne({ email });
if (admin && !reset) {
  console.log(`Admin ${email} already exists (add --reset to give it a new password).`);
} else {
  const password = given || crypto.randomBytes(12).toString("base64url");
  const passwordHash = await bcrypt.hash(password, 12);
  if (admin) {
    admin.set({ passwordHash, passwordVersion: admin.passwordVersion + 1, active: true });
    await admin.save();
  } else {
    await BrandsdoorSiteAdmin.create({ email, passwordHash });
  }
  console.log(`${admin ? "Password reset for" : "Admin created:"} ${email}`);
  if (!given) console.log(`Password: ${password}\n(Shown only now. Change it in the panel under Password.)`);
}

if (await BrandsdoorBlog.exists({})) console.log("Blogs: already there, left as they are");
else console.log(`Blogs added: ${(await BrandsdoorBlog.create(BLOGS)).length}`);

if (await BrandsdoorFaq.exists({})) console.log("FAQs: already there, left as they are");
else {
  await BrandsdoorFaq.create(FAQS.map(([question, answer], n) => ({ question, answer, sortOrder: n + 1 })));
  console.log(`FAQs added: ${FAQS.length}`);
}

await mongoose.disconnect();
