import authService from "../services/authService.js";
import { env } from "../config/env.js";
import { getAccessTokenMaxAge } from "../utils/tokens.js";

const REFRESH_COOKIE_MAX_AGE =
  env.REFRESH_TOKEN_EXPIRES_IN_DAYS * 24 * 60 * 60 * 1000;

const getCookieOptions = (path, maxAge, httpOnly = true) => ({
  httpOnly,
  secure: env.NODE_ENV === "production",
  sameSite: "lax",
  path,
  maxAge,
});

const getClearCookieOptions = (path, httpOnly = true) => ({
  httpOnly,
  secure: env.NODE_ENV === "production",
  sameSite: "lax",
  path,
});

const setAuthCookies = (res, result) => {
  const accessCookieMaxAge = getAccessTokenMaxAge(result.accessToken);

  res.cookie(
    "accessToken",
    result.accessToken,
    getCookieOptions("/api/v1", accessCookieMaxAge),
  );

  res.cookie(
    "refreshToken",
    result.refreshToken,
    getCookieOptions("/api/v1/auth", REFRESH_COOKIE_MAX_AGE),
  );

  res.cookie(
    "csrfToken",
    result.csrfToken,
    getCookieOptions("/", REFRESH_COOKIE_MAX_AGE, false),
  );

  // Remove the legacy CSRF cookie scoped to the API path.
  res.clearCookie("csrfToken", getClearCookieOptions("/api/v1", false));
};

const clearAuthCookies = (res) => {
  res.clearCookie("accessToken", getClearCookieOptions("/api/v1"));

  res.clearCookie("refreshToken", getClearCookieOptions("/api/v1/auth"));

  res.clearCookie("csrfToken", getClearCookieOptions("/", false));
  res.clearCookie("csrfToken", getClearCookieOptions("/api/v1", false));
};

export const register = async (req, res, next) => {
  try {
    const user = await authService.register(req.body);

    return res.status(201).json({
      success: true,
      message: "Account registered successfully.",
      data: {
        user,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const login = async (req, res, next) => {
  try {
    const result = await authService.login(req.body);

    setAuthCookies(res, result);

    return res.status(200).json({
      success: true,
      message: "Login successful.",
      data: {
        user: result.user,
        sessionExpiresAt: result.sessionExpiresAt,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const refresh = async (req, res, next) => {
  try {
    const result = await authService.refresh({
      refreshToken: req.cookies?.refreshToken,
    });

    setAuthCookies(res, result);

    return res.status(200).json({
      success: true,
      message: "Session refreshed successfully.",
      data: {
        user: result.user,
        sessionExpiresAt: result.sessionExpiresAt,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const logout = async (req, res, next) => {
  try {
    await authService.logout({
      userId: req.auth.userId,
      sessionId: req.auth.sessionId,
    });

    clearAuthCookies(res);

    return res.status(200).json({
      success: true,
      message: "Logout successful.",
    });
  } catch (error) {
    return next(error);
  }
};
