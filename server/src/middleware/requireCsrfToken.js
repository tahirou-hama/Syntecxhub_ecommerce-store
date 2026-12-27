import { timingSafeEqual } from "node:crypto";

import Session from "../models/Session.js";
import { hashCsrfToken } from "../utils/tokens.js";

const CSRF_TOKEN_PATTERN = /^[a-f0-9]{64}$/i;

const safeCompare = (first, second) => {
  if (
    typeof first !== "string" ||
    typeof second !== "string"
  ) {
    return false;
  }

  const firstBuffer = Buffer.from(first, "utf8");
  const secondBuffer = Buffer.from(second, "utf8");

  if (firstBuffer.length !== secondBuffer.length) {
    return false;
  }

  return timingSafeEqual(firstBuffer, secondBuffer);
};

export const createRequireCsrfToken = ({
  SessionModel = Session,
  csrfTokenHasher = hashCsrfToken,
  clock = () => new Date(),
} = {}) => {
  return async (req, res, next) => {
    const safeMethods = ["GET", "HEAD", "OPTIONS"];

    if (safeMethods.includes(req.method)) {
      return next();
    }

    if (!req.auth?.userId || !req.auth?.sessionId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const cookieToken = req.cookies?.csrfToken;
    const headerToken = req.get("X-CSRF-Token");

    if (
      typeof cookieToken !== "string" ||
      typeof headerToken !== "string" ||
      !CSRF_TOKEN_PATTERN.test(cookieToken) ||
      !CSRF_TOKEN_PATTERN.test(headerToken) ||
      !safeCompare(cookieToken, headerToken)
    ) {
      return res.status(403).json({
        success: false,
        message: "CSRF token validation failed.",
      });
    }

    try {
      const session = await SessionModel.findOne({
        _id: req.auth.sessionId,
        user: req.auth.userId,
        revokedAt: null,
        expiresAt: { $gt: clock() },
      }).select("+csrfTokenHash");

      if (
        !session ||
        typeof session.csrfTokenHash !== "string"
      ) {
        return res.status(403).json({
          success: false,
          message: "CSRF token validation failed.",
        });
      }

      const submittedTokenHash = csrfTokenHasher(cookieToken);

      if (!safeCompare(submittedTokenHash, session.csrfTokenHash)) {
        return res.status(403).json({
          success: false,
          message: "CSRF token validation failed.",
        });
      }

      return next();
    } catch (error) {
      return next(error);
    }
  };
};

const requireCsrfToken = createRequireCsrfToken();

export default requireCsrfToken;
