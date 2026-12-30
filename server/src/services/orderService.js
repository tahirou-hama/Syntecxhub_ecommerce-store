import Order from "../models/Order.js";
import Product from "../models/Product.js";
import { runInMongoTransaction } from "../infrastructure/database/transaction.js";
import { USER_ROLE_VALUES } from "../constants/roles.js";

const createHttpError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const createNotFoundError = () =>
  createHttpError("Order not found.", 404);

const createConflictError = (message) =>
  createHttpError(message, 409);

const VALID_TRANSITIONS = Object.freeze({
  pending: ["confirmed"],
  confirmed: ["processing"],
  processing: ["shipped"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
});

const CUSTOMER_CANCELLABLE_STATUSES = ["pending"];

const STAFF_CANCELLABLE_STATUSES = [
  "pending",
  "confirmed",
  "processing",
];

export const createOrderService = ({
  OrderModel = Order,
  ProductModel = Product,
  transactionRunner = runInMongoTransaction,
} = {}) => {
  const listCustomerOrders = async (customerId, query) => {
    const { page, limit } = query;
    const filter = { customer: customerId };
    const skip = (page - 1) * limit;

    const [orders, total] = await Promise.all([
      OrderModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit),

      OrderModel.countDocuments(filter),
    ]);

    return {
      orders,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    };
  };

  const getCustomerOrderById = async (customerId, orderId) => {
    const order = await OrderModel.findOne({
      _id: orderId,
      customer: customerId,
    });

    if (!order) {
      throw createNotFoundError();
    }

    return order;
  };

  const listManagedOrders = async (query) => {
    const { page, limit, status } = query;
    const filter = {};

    if (status) {
      filter.status = status;
    }

    const skip = (page - 1) * limit;

    const [orders, total] = await Promise.all([
      OrderModel.find(filter)
        .populate("customer", "firstName lastName email")
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit),

      OrderModel.countDocuments(filter),
    ]);

    return {
      orders,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    };
  };

  const getManagedOrderById = async (orderId) => {
    const order = await OrderModel.findById(orderId).populate("customer", "firstName lastName email");

    if (!order) {
      throw createNotFoundError();
    }

    return order;
  };

  const updateOrderStatus = async (orderId, nextStatus) => {
    const order = await OrderModel.findById(orderId);

    if (!order) {
      throw createNotFoundError();
    }

    const allowedStatuses = VALID_TRANSITIONS[order.status] ?? [];

    if (!allowedStatuses.includes(nextStatus)) {
      throw createConflictError(
        `An order cannot transition from "${order.status}" to "${nextStatus}".`,
      );
    }

    const updatedOrder = await OrderModel.findOneAndUpdate(
      {
        _id: orderId,
        status: order.status,
      },
      {
        $set: { status: nextStatus },
      },
      {
        returnDocument: "after",
        runValidators: true,
      },
    );

    if (!updatedOrder) {
      throw createConflictError(
        "The order status changed concurrently. Refresh and try again.",
      );
    }

    return updatedOrder;
  };

  const cancelOrder = async ({
    orderId,
    actorId,
    actorRole,
  }) => {
    if (!orderId || !actorId || !actorRole) {
      throw createHttpError("Cancellation information is incomplete.", 400);
    }

    if (!USER_ROLE_VALUES.includes(actorRole)) {
      throw createHttpError("You are not authorized to cancel orders.", 403);
    }

    const allowedStatuses =
      actorRole === "customer"
        ? CUSTOMER_CANCELLABLE_STATUSES
        : STAFF_CANCELLABLE_STATUSES;

    return transactionRunner(async (session) => {
      const order = await OrderModel.findById(orderId).session(session);

      if (!order) {
        throw createNotFoundError();
      }

      if (
        actorRole === "customer" &&
        order.customer.toString() !== actorId.toString()
      ) {
        throw createNotFoundError();
      }

      if (!allowedStatuses.includes(order.status)) {
        throw createConflictError(
          actorRole === "customer"
            ? "Customers can only cancel pending orders."
            : "This order can no longer be cancelled.",
        );
      }

      const cancelledAt = new Date();

      // Only one concurrent cancellation can change an allowed status
      // to cancelled. Inventory is restored only after this succeeds.
      const cancelledOrder = await OrderModel.findOneAndUpdate(
        {
          _id: orderId,
          status: { $in: allowedStatuses },
          ...(actorRole === "customer"
            ? { customer: actorId }
            : {}),
        },
        {
          $set: {
            status: "cancelled",
            cancelledAt,
            cancelledBy: actorId,
          },
        },
        {
          session,
          returnDocument: "after",
          runValidators: true,
        },
      );

      if (!cancelledOrder) {
        throw createConflictError(
          "The order changed while cancellation was being processed. Refresh and try again.",
        );
      }

      for (const item of cancelledOrder.items) {
        const stockUpdate = await ProductModel.updateOne(
          {
            _id: item.product,
            stockQuantity: {
              $lte: Number.MAX_SAFE_INTEGER - item.quantity,
            },
          },
          {
            $inc: {
              stockQuantity: item.quantity,
            },
          },
          { session },
        );

        if (stockUpdate.matchedCount !== 1) {
          throw createConflictError(
            "Inventory could not be restored safely. The cancellation was rolled back.",
          );
        }
      }

      return cancelledOrder;
    });
  };

  return {
    listCustomerOrders,
    getCustomerOrderById,
    listManagedOrders,
    getManagedOrderById,
    updateOrderStatus,
    cancelOrder,
  };
};

const orderService = createOrderService();

export default orderService;