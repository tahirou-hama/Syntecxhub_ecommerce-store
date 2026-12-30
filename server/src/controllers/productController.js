import productService from "../services/productService.js";

export const createProductController = ({ service = productService } = {}) => {
  const listProducts = async (req, res, next) => {
    try {
      const result = await service.listProducts(req.validated.query);

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  };

  const getManagedProducts = async (req, res, next) => {
    try {
      const result = await service.getManagedProducts(req.validated.query);

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  };

  const getManagedProductById = async (req, res, next) => {
    try {
      const product = await service.getManagedProductById(
        req.validated.params.id,
      );

      return res.status(200).json({
        success: true,
        data: { product },
      });
    } catch (error) {
      return next(error);
    }
  };

  const getProductBySlug = async (req, res, next) => {
    try {
      const product = await service.getProductBySlug(req.validated.params.slug);

      return res.status(200).json({
        success: true,
        data: { product },
      });
    } catch (error) {
      return next(error);
    }
  };

  const createProduct = async (req, res, next) => {
    try {
      const product = await service.createProduct(req.body, req.auth.userId);

      return res.status(201).json({
        success: true,
        message: "Product created successfully.",
        data: { product },
      });
    } catch (error) {
      return next(error);
    }
  };

  const updateProduct = async (req, res, next) => {
    try {
      const product = await service.updateProduct(
        req.validated.params.id,
        req.body,
        req.auth.userId,
      );

      return res.status(200).json({
        success: true,
        message: "Product updated successfully.",
        data: { product },
      });
    } catch (error) {
      return next(error);
    }
  };

  const archiveProduct = async (req, res, next) => {
    try {
      const product = await service.archiveProduct(
        req.validated.params.id,
        req.auth.userId,
      );

      return res.status(200).json({
        success: true,
        message: "Product archived successfully.",
        data: { product },
      });
    } catch (error) {
      return next(error);
    }
  };

  const restoreProduct = async (req, res, next) => {
    try {
      const product = await service.restoreProduct(
        req.validated.params.id,
        req.auth.userId,
      );

      return res.status(200).json({
        success: true,
        message: "Product restored successfully.",
        data: { product },
      });
    } catch (error) {
      return next(error);
    }
  };

  return {
    listProducts,
    getManagedProducts,
    getManagedProductById,
    getProductBySlug,
    createProduct,
    updateProduct,
    archiveProduct,
    restoreProduct,
  };
};

const productController = createProductController();

export const {
  listProducts,
  getManagedProducts,
  getManagedProductById,
  getProductBySlug,
  createProduct,
  updateProduct,
  archiveProduct,
  restoreProduct,
} = productController;
