import { Router } from "express";

import {
  listProducts,
  getManagedProducts,
  getManagedProductById,
  getProductBySlug,
  createProduct,
  updateProduct,
  archiveProduct,
  restoreProduct,
} from "../controllers/productController.js";

import authenticate from "../middleware/authenticate.js";
import requireTrustedOrigin from "../middleware/requireTrustedOrigin.js";
import requireCsrfToken from "../middleware/requireCsrfToken.js";
import requireRole from "../middleware/requireRole.js";
import validateRequest from "../middleware/validateRequest.js";

import { USER_ROLES } from "../constants/roles.js";

import {
  createProductSchema,
  updateProductSchema,
  productListQuerySchema,
  productIdParamsSchema,
  productSlugParamsSchema,
} from "../validators/productSchemas.js";

export const createProductRouter = ({
  trustedOriginMiddleware = requireTrustedOrigin,
  authenticateMiddleware = authenticate,
  csrfMiddleware = requireCsrfToken,
} = {}) => {
  const router = Router();

  const staffOrAdmin = requireRole(USER_ROLES.STAFF, USER_ROLES.ADMIN);

  const adminOnly = requireRole(USER_ROLES.ADMIN);

  // Public product browsing.
  router.get(
    "/",
    validateRequest(productListQuerySchema, "query"),
    listProducts,
  );

  // Register /manage before /:slug to avoid route conflicts.
  router.get(
    "/manage",
    authenticateMiddleware,
    staffOrAdmin,
    validateRequest(productListQuerySchema, "query"),
    getManagedProducts,
  );

  router.get(
    "/manage/:id",
    authenticateMiddleware,
    staffOrAdmin,
    validateRequest(productIdParamsSchema, "params"),
    getManagedProductById,
  );

  router.get(
    "/:slug",
    validateRequest(productSlugParamsSchema, "params"),
    getProductBySlug,
  );

  // Staff and admins can create products.
  router.post(
    "/",
    trustedOriginMiddleware,
    authenticateMiddleware,
    staffOrAdmin,
    csrfMiddleware,
    validateRequest(createProductSchema),
    createProduct,
  );

  // Staff and admins can update products.
  router.patch(
    "/:id",
    trustedOriginMiddleware,
    authenticateMiddleware,
    staffOrAdmin,
    csrfMiddleware,
    validateRequest(productIdParamsSchema, "params"),
    validateRequest(updateProductSchema),
    updateProduct,
  );

  // Only admins can archive or restore products.
  router.patch(
    "/:id/archive",
    trustedOriginMiddleware,
    authenticateMiddleware,
    adminOnly,
    csrfMiddleware,
    validateRequest(productIdParamsSchema, "params"),
    archiveProduct,
  );

  router.patch(
    "/:id/restore",
    trustedOriginMiddleware,
    authenticateMiddleware,
    adminOnly,
    csrfMiddleware,
    validateRequest(productIdParamsSchema, "params"),
    restoreProduct,
  );

  return router;
};

const productRoutes = createProductRouter();

export default productRoutes;
