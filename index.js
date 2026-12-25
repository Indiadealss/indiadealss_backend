import express from "express";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import cors from "cors";
import connectDB from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import propertyRoutes from './routes/propertyRoutes.js'
import bodyParser from "body-parser";
import citiesRoute from "./routes/citiesRoute.js"
import addresssearchRoute   from "./routes/addresssearch.js";
import featureRoute from "./routes/featureRoutes.js"
import leadRoute from "./routes/leadRoute.js";
import animitiesRoutes from "./routes/animitiesRoutes.js";
import rooms from "./routes/otheroomRoutes.js";
import propertyfeature from "./routes/propertyfeatureRoutes.js";
import additionalfeature from "./routes/additionalfeatureRoutes.js";
import overlookingfeature from "./routes/overlookingRoutes.js";
import pictureadd from "./routes/pictureRoutes.js";
import leaduserRoute from "./routes/gestLeadRoutes.js";
import adddealerRoute from "./routes/adddealerRoutes.js";
import upcomingadd from "./routes/upcomingRoutes.js";
import mycrmhomepageRoute from "./routes/mycrmhomepageRoutes.js";
import shortlistRoutes from "./routes/shortListRoutes.js";
import viewedRoutes from "./routes/viewedListRoutes.js";
import connectedRoutes from './routes/connectedRoutes.js';
import notificationsRoutes from './routes/notificationsRoutes.js';
import messageRoutes from './routes/messageRoutes.js';
import blogRoutes from './routes/blogRoutes.js';
import campainRoutes from './routes/campainRoutes.js';
import businessProfileRoutes from "./routes/Businessprofileroutes.js";
import teamMemberRoutes from "./routes/Teammemberroutes.js";
import verificationRoutes from "./routes/verificationRoutes.js";
import featuredPropertyRoutes from "./routes/featuredPropertyRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import formSubmissionRoutes from "./routes/formSubmissionRoutes.js";
import hrRoutes from "./routes/hrRoutes.js";
import property150Routes from "./routes/property150Routes.js";
import quintEssenceRoutes from "./routes/quintEssenceRoutes.js";
import prestigeRoutes from "./routes/prestigeRoutes.js";
import brandsdoorSiteRoutes from "./routes/brandsdoorSiteRoutes.js";
import { tenantScope } from "./config/hrTenant.js";

dotenv.config();
connectDB();
 // header('Access-Control-Allow-Origin', '*');  // Allow all origins
  // header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  // header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
const app = express();
// middlewares
app.use(express.json({ limit: '900mb' }));
app.use(express.urlencoded({ limit: '900mb', extended: true }));
app.use(bodyParser.json());
app.use(cookieParser());

// External form API has its own CORS, so mount it before the global CORS middleware
app.use("/api/form", formSubmissionRoutes);

const allowedOrigins = [
  "https://indiadealsgroup.com",
  "https://www.indiadealsgroup.com",
  "https://indiadealss.com",
  "https://www.indiadealss.com",
  "http://localhost:5173",   // 🔥 ADD THIS (vite)
  "http://localhost:5190",
  "https://indiadeals-hr.vercel.app",   // indiadeals_hr
  "https://indiadeals-hr.vercel.app/",
  "https://brandsdoor-hr.vercel.app",    // brandsdoor_hr (change if deployed elsewhere, or set HR_BRANDSDOOR_ORIGIN)
  "http://localhost:5191",               // brandsdoor_hr dev server
  ...(process.env.HR_BRANDSDOOR_ORIGIN || "").split(",").map((o) => o.trim()).filter(Boolean),
  "https://brandsdoor-crm.vercel.app",   // brandsdoor_crm (change if deployed elsewhere, or set BRANDSDOOR_CRM_ORIGIN)
  "http://localhost:5192",               // brandsdoor_crm dev server
  ...(process.env.BRANDSDOOR_CRM_ORIGIN || "").split(",").map((o) => o.trim()).filter(Boolean),
  "https://property150noida.com",       // Property150Noida.com website + admin panel
  "https://www.property150noida.com",
  ...(process.env.PROPERTY150_ORIGIN || "").split(",").map((o) => o.trim()).filter(Boolean),
  "https://prestige-group-website.vercel.app",   // Prestige website
  ...(process.env.PRESTIGE_ORIGIN || "").split(",").map((o) => o.trim()).filter(Boolean), // Prestige website, if not on indiadealss.com
  "https://brandsdoor.in",             // The Brands Door website + its admin panel
  "https://www.brandsdoor.in",
  "https://brandsdoor.co.in",
  "https://www.brandsdoor.co.in",
  ...(process.env.BRANDSDOOR_SITE_ORIGIN || "").split(",").map((o) => o.trim()).filter(Boolean), // if it is on another domain
  "http://localhost:3000" ,   // 🔥 ADD THIS (react)
  "http://192.168.1.34:5000"
];

app.use(cors({
  origin: allowedOrigins,
  credentials: true,   // 🔥 THIS IS THE FIX
}));

app.use((req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

// routes
app.use("/api/auth", authRoutes);
app.use("/api/property", propertyRoutes);
app.use("/api/cities",citiesRoute);
app.use("/api/searchaddress",addresssearchRoute);
app.use("/api/feature",featureRoute);
app.use("/api/aminities",animitiesRoutes);
app.use("/api/otherroom",rooms);
app.use("/api/propertyfeature",propertyfeature);
app.use("/api/additionalfeature",additionalfeature);
app.use("/api/picture",pictureadd);
app.use("/api/upcomingProjects",upcomingadd)
app.use("/api/overlookingfeature",overlookingfeature);
app.use("/api/lead",leadRoute);
app.use("/api/leaduser",leaduserRoute);
app.use("/api/adddealer",adddealerRoute);
app.use("/api/mycrmhomepage",mycrmhomepageRoute);
app.use("/api/shortlist", shortlistRoutes);
app.use("/api/viewed", viewedRoutes);
app.use("/api/connect", connectedRoutes);
app.use("/api/getAllnotification", notificationsRoutes);
app.use("/api/chat", messageRoutes);
app.use("/api/blogs",blogRoutes);
app.use("/api/campain",campainRoutes);
app.use("/api/business-profile", businessProfileRoutes);
app.use("/api/team-members", teamMemberRoutes);
app.use("/api/verification", verificationRoutes);
app.use("/api/featured", featuredPropertyRoutes);
app.use("/api/admin", adminRoutes);
// Property150Noida.com projects (public list + its admin panel)
app.use("/api/property150", property150Routes);
// Eldeco Quint Essence website: brochure leads
app.use("/api/quint-essence", quintEssenceRoutes);
// Prestige Group Sector 150 Noida website: enquiries
app.use("/api/prestige", prestigeRoutes);
// The Brands Door website: blogs + FAQs and their admin panel
app.use("/api/brandsdoor-site", brandsdoorSiteRoutes);
// HR portals: same API, one database per company
app.use("/api/hr", tenantScope("indiadeals"), hrRoutes);
// (the Brandsdoor CRM signs in here with the Brandsdoor HR login, like the IndiaDeals CRM on /api/hr)
app.use("/api/hr-brandsdoor", tenantScope("brandsdoor"), hrRoutes);

//app.listen(process.env.PORT, () => console.log(`Server running on :${process.env.PORT}`));

const PORT = process.env.PORT || 5001

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port:${process.env.PORT}`);
});

