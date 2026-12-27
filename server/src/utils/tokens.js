import { createHash, randomBytes } from "node:crypto";

import jwt from "jsonwebtoken";

import { env } from "../config/env.js";

const REFRESH_TOKEN_BYTES = 64;

export const generateRefreshToken = () => {
  return randomBytes(REFRESH_TOKEN_BYTES).toString("hex");
};

export const hashRefreshToken = (token) => {
  if (typeof token !== "string" || token.length === 0) {
    throw new TypeError("A valid refresh token is required.");
  }

  return createHash("sha256").update(token, "utf8").digest("hex");
};

export const generateAccessToken = ({ userId, sessionId }) => {
  if (!userId || !sessionId) {
    throw new TypeError("User ID and session ID are required.");
  }

  if (!env.JWT_ACCESS_SECRET) {
    throw new Error("JWT_ACCESS_SECRET is not configured.");
  }

  return jwt.sign(
    {
      sessionId,
    },
    env.JWT_ACCESS_SECRET,
    {
      subject: userId.toString(),
      expiresIn: env.JWT_ACCESS_EXPIRES_IN,
      algorithm: "HS256",
      issuer: "ecommerce-store-api",
      audience: "ecommerce-store-client",
    },
  );
};

export const verifyAccessToken = (token) => {
  if (!env.JWT_ACCESS_SECRET) {
    throw new Error("JWT_ACCESS_SECRET is not configured.");
  }

  return jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ["HS256"],
    issuer: "ecommerce-store-api",
    audience: "ecommerce-store-client",
  });
};

export const getAccessTokenMaxAge = (token, now = Date.now()) => {
  if (typeof token !== "string" || token.length === 0) {
    throw new TypeError("A valid access token is required.");
  }

  const decoded = jwt.decode(token);

  if (
    !decoded ||
    typeof decoded !== "object" ||
    !Number.isFinite(decoded.exp)
  ) {
    throw new TypeError("Access token must contain a valid expiration.");
  }

  const maxAge = decoded.exp * 1000 - now;

  if (maxAge <= 0) {
    throw new TypeError("Access token has expired.");
  }

  return maxAge;
};

export const calculateSessionExpiration = (from = new Date()) => {
  const expiration = new Date(from);

  expiration.setTime(
    expiration.getTime() +
      env.REFRESH_TOKEN_EXPIRES_IN_DAYS * 24 * 60 * 60 * 1000,
  );

  return expiration;
};

const CSRF_TOKEN_BYTES = 32;

export const generateCsrfToken = () => {
  return randomBytes(CSRF_TOKEN_BYTES).toString("hex");
};

export const hashCsrfToken = (token) => {
  if (typeof token !== "string" || token.length === 0) {
    throw new TypeError("A valid CSRF token is required.");
  }

  return createHash("sha256").update(token, "utf8").digest("hex");
};
