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

const getCustomerOrder = async (orderId) => {
  const response = await api.get(
    `${ORDERS_ENDPOINT}/${encodeURIComponent(orderId)}`,
  );

  return response.data.data;
};

const orderService = {
  checkout,
  getCustomerOrder,
};

export default orderService;
