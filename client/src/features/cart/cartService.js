import api from "../../api/axios";

const CART_ENDPOINT = "/cart";

const getCart = async () => {
  const response = await api.get(CART_ENDPOINT);
  return response.data.data;
};

const addItem = async (productId, quantity = 1) => {
  const response = await api.post(`${CART_ENDPOINT}/items`, {
    productId,
    quantity,
  });

  return response.data.data;
};

const updateItem = async (productId, quantity) => {
  const response = await api.patch(
    `${CART_ENDPOINT}/items/${encodeURIComponent(productId)}`,
    { quantity },
  );

  return response.data.data;
};

const removeItem = async (productId) => {
  const response = await api.delete(
    `${CART_ENDPOINT}/items/${encodeURIComponent(productId)}`,
  );

  return response.data.data;
};

const clearCart = async () => {
  const response = await api.delete(CART_ENDPOINT);
  return response.data.data;
};

const cartService = {
  getCart,
  addItem,
  updateItem,
  removeItem,
  clearCart,
};

export default cartService;