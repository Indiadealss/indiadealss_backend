import { isApprover } from "./approverAccess.js";

// Bulk project upload is open to every logged-in user; each user sees only their own uploads.
// These mobiles (plus the approvers in approverAccess.js) see everyone's bulk uploads.
export const BULK_UPLOAD_ADMIN_MOBILES = ["+919818763100"];

// compare on the last 10 digits so "+91 79065 18272", "919818763100" and "9818763100" all match
const last10 = (mobile) => String(mobile || "").replace(/\D/g, "").slice(-10);

export const canSeeAllBulkUploads = (mobile) =>
  isApprover(mobile) ||
  (!!last10(mobile) && BULK_UPLOAD_ADMIN_MOBILES.some((m) => last10(m) === last10(mobile)));
