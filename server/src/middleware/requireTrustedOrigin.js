import { env } from "../config/env.js";

const requireTrustedOrigin = (req, res, next) => {
  const origin = req.get("Origin");

  if (!origin || origin !== env.CLIENT_URL) {
    return res.status(403).json({
      success: false,
      message: "Request origin is not allowed.",
    });
  }

  return next();
};

export default requireTrustedOrigin;
