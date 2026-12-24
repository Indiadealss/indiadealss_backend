import crypto from "crypto";
import jwt from "jsonwebtoken";

// Logins of website visitors (Property150 users). Signed with their own key,
// derived from JWT_SECRET (or PROPERTY150_JWT_SECRET), so they are not valid
// as portal logins or as Property150 admin logins.
const key = () => {
  const base = process.env.PROPERTY150_JWT_SECRET || process.env.JWT_SECRET;
  if (!base) throw new Error("JWT_SECRET is not set");
  return crypto.createHmac("sha256", base).update("property150-user").digest("hex");
};
const SCOPE = "property150-user";

export const signUserToken = (user) =>
  jwt.sign({ sub: String(user._id), scope: SCOPE, pv: user.passwordVersion }, key(), { expiresIn: "30d" });

export const verifyUserToken = (token) => {
  const p = jwt.verify(token, key());
  if (p.scope !== SCOPE || !p.sub) throw new Error("Wrong token");
  return p;
};
