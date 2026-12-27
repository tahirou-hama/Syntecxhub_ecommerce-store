import { timingSafeEqual } from "node:crypto";

import RefreshToken from "../models/RefreshToken.js";
import Session from "../models/Session.js";
import { hashCsrfToken, hashRefreshToken } from "../utils/tokens.js";

const CSRF_TOKEN_PATTERN = /^[a-f0-9]{64}$/i;

const safeCompare = (first, second) => {
  if (typeof first !== "string" || typeof second !== "string") {
    return false;
  }

  const firstBuffer = Buffer.from(first, "utf8");
  const secondBuffer = Buffer.from(second, "utf8");

  if (firstBuffer.length !== secondBuffer.length) {
    return false;
  }

  return timingSafeEqual(firstBuffer, secondBuffer);
};

const sendCsrfError = (res) =>
  res.status(403).json({
    success: false,
    message: "CSRF token validation failed.",
  });

const sendRefreshError = (res) =>
  res.status(401).json({
    success: false,
    message: "Invalid or expired refresh token.",
  });

export const createRequireRefreshCsrfToken = ({
  RefreshTokenModel = RefreshToken,
  SessionModel = Session,
  refreshTokenHasher = hashRefreshToken,
  csrfTokenHasher = hashCsrfToken,
  clock = () => new Date(),
} = {}) => {
  return async (req, res, next) => {
    const cookieToken = req.cookies?.csrfToken;
    const headerToken = req.get("X-CSRF-Token");

    if (
      typeof cookieToken !== "string" ||
      typeof headerToken !== "string" ||
      !CSRF_TOKEN_PATTERN.test(cookieToken) ||
      !CSRF_TOKEN_PATTERN.test(headerToken) ||
      !safeCompare(cookieToken, headerToken)
    ) {
      return sendCsrfError(res);
    }

    const refreshToken = req.cookies?.refreshToken;

    if (typeof refreshToken !== "string" || refreshToken.length === 0) {
      return sendRefreshError(res);
    }

    try {
      const now = clock();
      const presentedTokenHash = refreshTokenHasher(refreshToken);

      const tokenRecord = await RefreshTokenModel.findOne({
        tokenHash: presentedTokenHash,
        expiresAt: { $gt: now },
      }).select("+tokenHash");

      if (!tokenRecord) {
        return sendRefreshError(res);
      }

      // Let the auth service detect reuse of a previously consumed token.
      // The cookie/header equality check above still protects this route.
      if (tokenRecord.consumedAt) {
        return next();
      }

      const session = await SessionModel.findOne({
        _id: tokenRecord.session,
        revokedAt: null,
        expiresAt: { $gt: now },
      }).select("+csrfTokenHash +refreshTokenHash");

      if (
        !session ||
        typeof session.csrfTokenHash !== "string" ||
        typeof session.refreshTokenHash !== "string" ||
        !safeCompare(session.refreshTokenHash, presentedTokenHash)
      ) {
        return sendRefreshError(res);
      }

      const submittedCsrfHash = csrfTokenHasher(cookieToken);

      if (!safeCompare(submittedCsrfHash, session.csrfTokenHash)) {
        return sendCsrfError(res);
      }

      return next();
    } catch (error) {
      return next(error);
    }
  };
};

const requireRefreshCsrfToken = createRequireRefreshCsrfToken();

export default requireRefreshCsrfToken;
