import jwt from "jsonwebtoken";

// Like authMiddleware, but also accepts "Authorization: Bearer <token>".
// The Property150Noida.com admin panel runs on its own domain, where the
// .brandsdoor.in login cookie is not sent, so it sends the token from
// /api/auth/login in the header instead. Same JWT_SECRET, same tokens.
const property150Auth = (req, res, next) => {
  const header = req.headers.authorization || "";
  const bearer = header.startsWith("Bearer ") ? header.slice(7).trim() : null;
  const token = bearer || req.cookies?.token;
  if (!token) return res.status(401).json({ message: "Unauthorized" });

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (err) {
    return res.status(401).json({ message: "Invalid token" });
  }
};

export default property150Auth;
