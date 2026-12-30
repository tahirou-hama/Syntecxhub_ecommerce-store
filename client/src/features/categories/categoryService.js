import api from "../../api/axios";

const CATEGORY_ENDPOINT = "/categories";

const getCategories = async () => {
  const response = await api.get(CATEGORY_ENDPOINT);
  return response.data.data.categories;
};

const getManagedCategories = async () => {
  const response = await api.get(`${CATEGORY_ENDPOINT}/manage`);
  return response.data.data.categories;
};

const createCategory = async (categoryData) => {
  const response = await api.post(CATEGORY_ENDPOINT, categoryData);
  return response.data.data.category;
};

const updateCategory = async (categoryId, categoryData) => {
  const response = await api.patch(
    `${CATEGORY_ENDPOINT}/${encodeURIComponent(categoryId)}`,
    categoryData,
  );

  return response.data.data.category;
};

const deactivateCategory = async (categoryId) => {
  const response = await api.patch(
    `${CATEGORY_ENDPOINT}/${encodeURIComponent(categoryId)}/deactivate`,
  );

  return response.data.data.category;
};

const reactivateCategory = async (categoryId) => {
  const response = await api.patch(
    `${CATEGORY_ENDPOINT}/${encodeURIComponent(categoryId)}/reactivate`,
  );

  return response.data.data.category;
};

const categoryService = {
  getCategories,
  getManagedCategories,
  createCategory,
  updateCategory,
  deactivateCategory,
  reactivateCategory,
};

export default categoryService;
