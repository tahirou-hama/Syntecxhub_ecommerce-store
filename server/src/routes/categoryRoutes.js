import { Router } from "express";

import {
  createCategory,
  deactivateCategory,
  getManagedCategories,
  listCategories,
  reactivateCategory,
  updateCategory,
} from "../controllers/categoryController.js";

import authenticate from "../middleware/authenticate.js";
import requireTrustedOrigin from "../middleware/requireTrustedOrigin.js";
import requireCsrfToken from "../middleware/requireCsrfToken.js";
import requireRole from "../middleware/requireRole.js";
import validateRequest from "../middleware/validateRequest.js";

import { USER_ROLES } from "../constants/roles.js";

import {
  categoryIdParamsSchema,
  createCategorySchema,
  updateCategorySchema,
} from "../validators/categorySchemas.js";

export const createCategoryRouter = ({
  trustedOriginMiddleware = requireTrustedOrigin,
  authenticateMiddleware = authenticate,
  csrfMiddleware = requireCsrfToken,
} = {}) => {
  const router = Router();

  const staffOrAdmin = requireRole(USER_ROLES.STAFF, USER_ROLES.ADMIN);
  const adminOnly = requireRole(USER_ROLES.ADMIN);

  // Public users can view active categories.
  router.get("/", listCategories);

  // Staff and admins can view active and inactive categories.
  router.get(
    "/manage",
    authenticateMiddleware,
    staffOrAdmin,
    getManagedCategories,
  );

  // Staff and admins can create categories.
  router.post(
    "/",
    trustedOriginMiddleware,
    authenticateMiddleware,
    staffOrAdmin,
    csrfMiddleware,
    validateRequest(createCategorySchema),
    createCategory,
  );

  // Staff and admins can update categories.
  router.patch(
    "/:id",
    trustedOriginMiddleware,
    authenticateMiddleware,
    staffOrAdmin,
    csrfMiddleware,
    validateRequest(categoryIdParamsSchema, "params"),
    validateRequest(updateCategorySchema),
    updateCategory,
  );

  // Only admins can deactivate categories.
  router.patch(
    "/:id/deactivate",
    trustedOriginMiddleware,
    authenticateMiddleware,
    adminOnly,
    csrfMiddleware,
    validateRequest(categoryIdParamsSchema, "params"),
    deactivateCategory,
  );

  // Only admins can reactivate categories.
  router.patch(
    "/:id/reactivate",
    trustedOriginMiddleware,
    authenticateMiddleware,
    adminOnly,
    csrfMiddleware,
    validateRequest(categoryIdParamsSchema, "params"),
    reactivateCategory,
  );

  return router;
};

const categoryRoutes = createCategoryRouter();

export default categoryRoutes;
