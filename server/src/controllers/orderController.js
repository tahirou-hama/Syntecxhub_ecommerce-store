import checkoutService from "../services/checkoutService.js";
import orderService from "../services/orderService.js";

export const createOrderController = ({
  service = checkoutService,
  managementService = orderService,
} = {}) => {
  const checkout = async (req, res, next) => {
    try {
      const result = await service.checkout({
        customerId: req.auth.userId,
        shippingAddress: req.body.shippingAddress,
        idempotencyKey: req.validated.headers.idempotencyKey,
      });

      return res.status(201).json({
        success: true,
        message: "Order placed successfully.",
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  };

  const listMyOrders = async (req, res, next) => {
    try {
      const result = await managementService.listCustomerOrders(
        req.auth.userId,
        req.validated.query,
      );

      return res.status(200).json({
        success: true,
        data: result.orders,
        pagination: result.pagination,
      });
    } catch (error) {
      return next(error);
    }
  };

  const getMyOrder = async (req, res, next) => {
    try {
      const order = await managementService.getCustomerOrderById(
        req.auth.userId,
        req.validated.params.id,
      );

      return res.status(200).json({
        success: true,
        data: order,
      });
    } catch (error) {
      return next(error);
    }
  };

  const listManagedOrders = async (req, res, next) => {
    try {
      const result = await managementService.listManagedOrders(
        req.validated.query,
      );

      return res.status(200).json({
        success: true,
        data: result.orders,
        pagination: result.pagination,
      });
    } catch (error) {
      return next(error);
    }
  };

  const getManagedOrder = async (req, res, next) => {
    try {
      const order = await managementService.getManagedOrderById(
        req.validated.params.id,
      );

      return res.status(200).json({
        success: true,
        data: order,
      });
    } catch (error) {
      return next(error);
    }
  };

  const updateOrderStatus = async (req, res, next) => {
    try {
      const order = await managementService.updateOrderStatus(
        req.validated.params.id,
        req.body.status,
      );

      return res.status(200).json({
        success: true,
        message: "Order status updated successfully.",
        data: order,
      });
    } catch (error) {
      return next(error);
    }
  };

  const cancelMyOrder = async (req, res, next) => {
    try {
      const order = await managementService.cancelOrder({
        orderId: req.validated.params.id,
        actorId: req.auth.userId,
        actorRole: req.auth.role,
      });

      return res.status(200).json({
        success: true,
        message: "Order cancelled successfully.",
        data: order,
      });
    } catch (error) {
      return next(error);
    }
  };

  const cancelManagedOrder = async (req, res, next) => {
    try {
      const order = await managementService.cancelOrder({
        orderId: req.validated.params.id,
        actorId: req.auth.userId,
        actorRole: req.auth.role,
      });

      return res.status(200).json({
        success: true,
        message: "Order cancelled successfully.",
        data: order,
      });
    } catch (error) {
      return next(error);
    }
  };

  return {
    checkout,
    listMyOrders,
    getMyOrder,
    listManagedOrders,
    getManagedOrder,
    updateOrderStatus,
    cancelMyOrder,
    cancelManagedOrder,
  };
};

const orderController = createOrderController();

export const {
  checkout,
  listMyOrders,
  getMyOrder,
  listManagedOrders,
  getManagedOrder,
  updateOrderStatus,
  cancelMyOrder,
  cancelManagedOrder,
} = orderController;

export default orderController;