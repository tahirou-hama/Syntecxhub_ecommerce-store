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

const orderService = {
  checkout,
  getCustomerOrders,
  getCustomerOrder,
  cancelCustomerOrder,
};

export default orderService;
