import api from "../../api/axios";

const ORDERS_ENDPOINT = "/orders";

const checkout = async (shippingAddress, idempotencyKey) => {
  const response = await api.post(
    `${ORDERS_ENDPOINT}/checkout`,
    { shippingAddress },
    {
      headers: {
        "Idempotency-Key": idempotencyKey,
      },
    },
  );

  return response.data.data;
};

const getCustomerOrders = async (page = 1, limit = 10) => {
  const response = await api.get(ORDERS_ENDPOINT, {
    params: { page, limit },
  });

  return {
    orders: response.data.data,
    pagination: response.data.pagination,
  };
};

const getCustomerOrder = async (orderId) => {
  const response = await api.get(
    `${ORDERS_ENDPOINT}/${encodeURIComponent(orderId)}`,
  );

  return response.data.data;
};

const cancelCustomerOrder = async (orderId) => {
  const response = await api.patch(
    `${ORDERS_ENDPOINT}/${encodeURIComponent(orderId)}/cancel`,
  );

  return response.data.data;
};

// Staff/admin: list all orders with pagination and optional status filtering.
const getManagedOrders = async (page = 1, limit = 10, status) => {
  const response = await api.get(`${ORDERS_ENDPOINT}/manage`, {
    params: {
      page,
      limit,
      ...(status ? { status } : {}),
    },
  });

  return {
    orders: response.data.data,
    pagination: response.data.pagination,
  };
};

// Staff/admin: retrieve an individual order with customer information.
const getManagedOrder = async (orderId) => {
  const response = await api.get(
    `${ORDERS_ENDPOINT}/manage/${encodeURIComponent(orderId)}`,
  );

  return response.data.data;
};

// Staff/admin: advance an order through the permitted status transitions.
const updateManagedOrderStatus = async (orderId, status) => {
  const response = await api.patch(
    `${ORDERS_ENDPOINT}/manage/${encodeURIComponent(orderId)}/status`,
    { status },
  );

  return response.data.data;
};

// Staff/admin: cancel an eligible order.
const cancelManagedOrder = async (orderId) => {
  const response = await api.patch(
    `${ORDERS_ENDPOINT}/manage/${encodeURIComponent(orderId)}/cancel`,
  );

  return response.data.data;
};

const orderService = {
  checkout,
  getCustomerOrders,
  getCustomerOrder,
  cancelCustomerOrder,
  getManagedOrders,
  getManagedOrder,
  updateManagedOrderStatus,
  cancelManagedOrder,
};

export default orderService;
