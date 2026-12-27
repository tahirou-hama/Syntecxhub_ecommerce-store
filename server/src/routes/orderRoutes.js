import { Router } from "express";

import orderController from "../controllers/orderController.js";

import authenticate from "../middleware/authenticate.js";
import requireTrustedOrigin from "../middleware/requireTrustedOrigin.js";
import requireCsrfToken from "../middleware/requireCsrfToken.js";
import requireRole from "../middleware/requireRole.js";
import validateRequest from "../middleware/validateRequest.js";

import { USER_ROLES } from "../constants/roles.js";

import {
  checkoutSchema,
  checkoutHeadersSchema,
} from "../validators/checkoutSchemas.js";

import {
  orderListQuerySchema,
  orderIdParamsSchema,
  orderStatusSchema,
} from "../validators/orderSchemas.js";

export const createOrderRouter = ({
  trustedOriginMiddleware = requireTrustedOrigin,
  authenticateMiddleware = authenticate,
  csrfMiddleware = requireCsrfToken,
  controller = orderController,
  checkoutController = controller.checkout,
} = {}) => {
  const router = Router();

  const customerOnly = requireRole(USER_ROLES.CUSTOMER);
  const staffOrAdmin = requireRole(
    USER_ROLES.STAFF,
    USER_ROLES.ADMIN,
  );

  const validateCheckoutHeaders = (req, res, next) => {
    const result = checkoutHeadersSchema.safeParse({
      idempotencyKey: req.get("Idempotency-Key"),
    });

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: "Request validation failed.",
        errors: result.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    req.validated = req.validated || {};
    req.validated.headers = result.data;

    return next();
  };

  // Customer order history and checkout.
  router.get(
    "/",
    authenticateMiddleware,
    customerOnly,
    validateRequest(orderListQuerySchema, "query"),
    controller.listMyOrders,
  );

  router.post(
    "/checkout",
    trustedOriginMiddleware,
    authenticateMiddleware,
    customerOnly,
    csrfMiddleware,
    validateRequest(checkoutSchema),
    validateCheckoutHeaders,
    checkoutController,
  );

  // Staff/admin order management routes must be registered
  // before the customer "/:id" route.
  router.get(
    "/manage",
    authenticateMiddleware,
    staffOrAdmin,
    validateRequest(orderListQuerySchema, "query"),
    controller.listManagedOrders,
  );

  router.get(
    "/manage/:id",
    authenticateMiddleware,
    staffOrAdmin,
    validateRequest(orderIdParamsSchema, "params"),
    controller.getManagedOrder,
  );

  router.patch(
    "/manage/:id/status",
    trustedOriginMiddleware,
    authenticateMiddleware,
    staffOrAdmin,
    csrfMiddleware,
    validateRequest(orderIdParamsSchema, "params"),
    validateRequest(orderStatusSchema),
    controller.updateOrderStatus,
  );

  router.patch(
    "/manage/:id/cancel",
    trustedOriginMiddleware,
    authenticateMiddleware,
    staffOrAdmin,
    csrfMiddleware,
    validateRequest(orderIdParamsSchema, "params"),
    controller.cancelManagedOrder,
  );

  // Customer detail and cancellation routes.
  router.get(
    "/:id",
    authenticateMiddleware,
    customerOnly,
    validateRequest(orderIdParamsSchema, "params"),
    controller.getMyOrder,
  );

  router.patch(
    "/:id/cancel",
    trustedOriginMiddleware,
    authenticateMiddleware,
    customerOnly,
    csrfMiddleware,
    validateRequest(orderIdParamsSchema, "params"),
    controller.cancelMyOrder,
  );

  return router;
};

const orderRoutes = createOrderRouter();

export default orderRoutes;