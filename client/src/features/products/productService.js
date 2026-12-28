import api from "../../api/axios";

const PRODUCT_ENDPOINT = "/products";

const getProducts = async (params = {}) => {
  const response = await api.get(PRODUCT_ENDPOINT, { params });
  return response.data.data;
};

const getProductBySlug = async (slug) => {
  const response = await api.get(
    `${PRODUCT_ENDPOINT}/${encodeURIComponent(slug)}`,
  );

  return response.data.data.product;
};

const productService = {
  getProducts,
  getProductBySlug,
};

export default productService;
