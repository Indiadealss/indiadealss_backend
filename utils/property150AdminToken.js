import crypto from "crypto";
import jwt from "jsonwebtoken";

// Property150 admin logins are signed with a key derived from JWT_SECRET (or
// PROPERTY150_JWT_SECRET if set), so they are not valid portal logins and
// portal logins are not valid here.
const key = () => {
  const base = process.env.PROPERTY150_JWT_SECRET || process.env.JWT_SECRET;
  if (!base) throw new Error("JWT_SECRET is not set");
  return crypto.createHmac("sha256", base).update("property150-admin").digest("hex");
};

const SCOPE = "property150-admin";
export const TOKEN_DAYS = 7;

export const signAdminToken = (admin) =>
  jwt.sign({ sub: String(admin._id), scope: SCOPE, pv: admin.passwordVersion }, key(), {
    expiresIn: `${TOKEN_DAYS}d`,
  });

// returns the payload, or throws
export const verifyAdminToken = (token) => {
  const p = jwt.verify(token, key());
  if (p.scope !== SCOPE || !p.sub) throw new Error("Wrong token");
  return p;
};
