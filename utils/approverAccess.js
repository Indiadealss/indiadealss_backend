// Mobile numbers that may approve / reject properties and see every lead.
// Keep in sync with APPROVER_MOBILES in the frontend (dsi_portal/src/utils/permissions.js).
export const APPROVER_MOBILES = ["+919818752056"];

// compare on the last 10 digits so "+91 98187 52056", "919818752056" and "9818752056" all match
const last10 = (mobile) => String(mobile || "").replace(/\D/g, "").slice(-10);

export const isApprover = (mobile) =>
  !!last10(mobile) && APPROVER_MOBILES.some((m) => last10(m) === last10(mobile));
