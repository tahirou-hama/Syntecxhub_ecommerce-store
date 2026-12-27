import { USER_ROLE_VALUES } from "../constants/roles.js";

export default function requireRole(...allowedRoles) {
  if (allowedRoles.length === 0) {
    throw new TypeError("At least one allowed role must be specified.");
  }

  const invalidRoles = allowedRoles.filter(
    (role) => !USER_ROLE_VALUES.includes(role)
  );

  if (invalidRoles.length > 0) {
    throw new TypeError(
      `Invalid role configuration: ${invalidRoles.join(", ")}`
    );
  }

  const permittedRoles = new Set(allowedRoles);

  return function roleAuthorizationMiddleware(req, res, next) {
    if (!req.auth || !req.auth.role) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (!permittedRoles.has(req.auth.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to perform this action.",
      });
    }

    return next();
  };
}
