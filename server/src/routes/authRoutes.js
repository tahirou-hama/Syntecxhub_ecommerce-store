import { Router } from "express";
import { rateLimit } from "express-rate-limit";

import {
  register,
  login,
  refresh,
  logout,
} from "../controllers/authController.js";

import validateRequest from "../middleware/validateRequest.js";
import requireTrustedOrigin from "../middleware/requireTrustedOrigin.js";
import authenticate from "../middleware/authenticate.js";
import requireCsrfToken from "../middleware/requireCsrfToken.js";
import requireRefreshCsrfToken from "../middleware/requireRefreshCsrfToken.js";

import {
  registerSchema,
  loginSchema,
} from "../validators/authSchemas.js";

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      message: "Too many login attempts. Please try again later.",
    });
  },
});

const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      message: "Too many refresh attempts. Please try again later.",
    });
  },
});

export const createAuthRouter = ({
  trustedOriginMiddleware = requireTrustedOrigin,
  authenticateMiddleware = authenticate,
  csrfMiddleware = requireCsrfToken,
  refreshCsrfMiddleware = requireRefreshCsrfToken,
} = {}) => {
  const router = Router();

  router.post(
    "/register",
    trustedOriginMiddleware,
    validateRequest(registerSchema),
    register,
  );

  router.post(
    "/login",
    trustedOriginMiddleware,
    loginLimiter,
    validateRequest(loginSchema),
    login,
  );

  router.post(
    "/refresh",
    trustedOriginMiddleware,
    refreshLimiter,
    refreshCsrfMiddleware,
    refresh,
  );

  router.post(
    "/logout",
    trustedOriginMiddleware,
    authenticateMiddleware,
    csrfMiddleware,
    logout,
  );

  return router;
};

const authRoutes = createAuthRouter();

export default authRoutes;
