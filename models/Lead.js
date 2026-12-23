import mongoose from "mongoose";

const LeadSchema = new mongoose.Schema({
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: undefined,   // ✅ IMPORTANT
    sparse: true          // ✅ IMPORTANT
  },
  Name: {
    type: String,
  },
  PhoneNumber: {
    type: String,
  },
  leadIdentity:{
    type: String,
  },
  projectname: {
    type: String,
  },
  // optional: pop-up enquiries from listing pages aren't about one property
  property_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Property",
  },
  email: {
    type: String,
  },
  Requirements: {
    type: String,
  },
  source: {
    type: String, // e.g. "popup-enquiry"
  },
  page: {
    type: String, // website page the enquiry was sent from
  },
  purpose: {
    type: String
  },
  message: {
    type: String,
  },
  projectOwner:{
    type: String,
    required: true
  },
  spid: {
    type: String,
    sparse: true
  },
  npxid: {
    type: String,
    sparse: true
  }
}, { timestamps: true });

const Lead = mongoose.model("Lead", LeadSchema);
export default Lead;
