import api from "../../api/axios";

const PRODUCT_ENDPOINT = "/products";

const getProducts = async (params = {}) => {
  const response = await api.get(PRODUCT_ENDPOINT, { params });
  return response.data.data;
};

const getManagedProducts = async (params = {}) => {
  const response = await api.get(`${PRODUCT_ENDPOINT}/manage`, { params });
  return response.data.data;
};

const getManagedProductById = async (productId) => {
  const response = await api.get(
    `${PRODUCT_ENDPOINT}/manage/${encodeURIComponent(productId)}`,
  );

  return response.data.data.product;
};
const getProductBySlug = async (slug) => {
  const response = await api.get(
    `${PRODUCT_ENDPOINT}/${encodeURIComponent(slug)}`,
  );

  return response.data.data.product;
};

const createProduct = async (productData) => {
  const response = await api.post(PRODUCT_ENDPOINT, productData);
  return response.data.data.product;
};

const updateProduct = async (productId, productData) => {
  const response = await api.patch(
    `${PRODUCT_ENDPOINT}/${encodeURIComponent(productId)}`,
    productData,
  );

  return response.data.data.product;
};

const archiveProduct = async (productId) => {
  const response = await api.patch(
    `${PRODUCT_ENDPOINT}/${encodeURIComponent(productId)}/archive`,
  );

  return response.data.data.product;
};

const restoreProduct = async (productId) => {
  const response = await api.patch(
    `${PRODUCT_ENDPOINT}/${encodeURIComponent(productId)}/restore`,
  );

  return response.data.data.product;
};

const productService = {
  getProducts,
  getManagedProducts,
  getManagedProductById,
  getProductBySlug,
  createProduct,
  updateProduct,
  archiveProduct,
  restoreProduct,
};

export default productService;
