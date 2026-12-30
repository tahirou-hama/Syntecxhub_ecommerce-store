import categoryService from "../services/categoryService.js";

export const createCategoryController = ({
  service = categoryService,
} = {}) => {
  const listCategories = async (req, res, next) => {
    try {
      const categories = await service.listCategories();

      return res.status(200).json({
        success: true,
        data: { categories },
      });
    } catch (error) {
      return next(error);
    }
  };

  const getManagedCategories = async (req, res, next) => {
    try {
      const categories = await service.listCategories({
        includeInactive: true,
      });

      return res.status(200).json({
        success: true,
        data: { categories },
      });
    } catch (error) {
      return next(error);
    }
  };

  const createCategory = async (req, res, next) => {
    try {
      const category = await service.createCategory(
        req.body,
        req.auth.userId,
      );

      return res.status(201).json({
        success: true,
        message: "Category created successfully.",
        data: { category },
      });
    } catch (error) {
      return next(error);
    }
  };

  const updateCategory = async (req, res, next) => {
    try {
      const category = await service.updateCategory(
        req.validated.params.id,
        req.body,
        req.auth.userId,
      );

      return res.status(200).json({
        success: true,
        message: "Category updated successfully.",
        data: { category },
      });
    } catch (error) {
      return next(error);
    }
  };

  const deactivateCategory = async (req, res, next) => {
    try {
      const category = await service.deactivateCategory(
        req.validated.params.id,
        req.auth.userId,
      );

      return res.status(200).json({
        success: true,
        message: "Category deactivated successfully.",
        data: { category },
      });
    } catch (error) {
      return next(error);
    }
  };

  const reactivateCategory = async (req, res, next) => {
    try {
      const category = await service.reactivateCategory(
        req.validated.params.id,
        req.auth.userId,
      );

      return res.status(200).json({
        success: true,
        message: "Category reactivated successfully.",
        data: { category },
      });
    } catch (error) {
      return next(error);
    }
  };

  return {
    listCategories,
    getManagedCategories,
    createCategory,
    updateCategory,
    deactivateCategory,
    reactivateCategory,
  };
};

const categoryController = createCategoryController();

export const {
  listCategories,
  getManagedCategories,
  createCategory,
  updateCategory,
  deactivateCategory,
  reactivateCategory,
} = categoryController;
