import { Router } from "express";

import {
  getCart,
  addItem,
  updateItem,
  removeItem,
  clearCart,
} from "../controllers/cartController.js";

import authenticate from "../middleware/authenticate.js";
import requireTrustedOrigin from "../middleware/requireTrustedOrigin.js";
import requireCsrfToken from "../middleware/requireCsrfToken.js";
import requireRole from "../middleware/requireRole.js";
import validateRequest from "../middleware/validateRequest.js";

import { USER_ROLES } from "../constants/roles.js";

import {
  addCartItemSchema,
  updateCartItemSchema,
  cartProductIdParamsSchema,
} from "../validators/cartSchemas.js";

export const createCartRouter = ({
  trustedOriginMiddleware = requireTrustedOrigin,
  authenticateMiddleware = authenticate,
  csrfMiddleware = requireCsrfToken,
} = {}) => {
  const router = Router();

  const customerOnly = requireRole(USER_ROLES.CUSTOMER);

  // Every cart operation requires an authenticated customer.
  router.get(
    "/",
    authenticateMiddleware,
    customerOnly,
    getCart,
  );

  router.post(
    "/items",
    trustedOriginMiddleware,
    authenticateMiddleware,
    customerOnly,
    csrfMiddleware,
    validateRequest(addCartItemSchema),
    addItem,
  );

  router.patch(
    "/items/:productId",
    trustedOriginMiddleware,
    authenticateMiddleware,
    customerOnly,
    csrfMiddleware,
    validateRequest(cartProductIdParamsSchema, "params"),
    validateRequest(updateCartItemSchema),
    updateItem,
  );

  router.delete(
    "/items/:productId",
    trustedOriginMiddleware,
    authenticateMiddleware,
    customerOnly,
    csrfMiddleware,
    validateRequest(cartProductIdParamsSchema, "params"),
    removeItem,
  );

  router.delete(
    "/",
    trustedOriginMiddleware,
    authenticateMiddleware,
    customerOnly,
    csrfMiddleware,
    clearCart,
  );

  return router;
};

const cartRoutes = createCartRouter();

export default cartRoutes;