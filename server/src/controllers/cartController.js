import cartService from "../services/cartService.js";

export const createCartController = ({
  service = cartService,
} = {}) => {
  const getCart = async (req, res, next) => {
    try {
      const result = await service.getCart(req.auth.userId);

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  };

  const addItem = async (req, res, next) => {
    try {
      const result = await service.addItem(
        req.auth.userId,
        req.body.productId,
        req.body.quantity,
      );

      return res.status(200).json({
        success: true,
        message: "Item added to cart successfully.",
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  };

  const updateItem = async (req, res, next) => {
    try {
      const result = await service.updateItem(
        req.auth.userId,
        req.validated.params.productId,
        req.body.quantity,
      );

      return res.status(200).json({
        success: true,
        message: "Cart item updated successfully.",
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  };

  const removeItem = async (req, res, next) => {
    try {
      const result = await service.removeItem(
        req.auth.userId,
        req.validated.params.productId,
      );

      return res.status(200).json({
        success: true,
        message: "Cart item removed successfully.",
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  };

  const clearCart = async (req, res, next) => {
    try {
      const result = await service.clearCart(req.auth.userId);

      return res.status(200).json({
        success: true,
        message: "Cart cleared successfully.",
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  };

  return {
    getCart,
    addItem,
    updateItem,
    removeItem,
    clearCart,
  };
};

const cartController = createCartController();

export const {
  getCart,
  addItem,
  updateItem,
  removeItem,
  clearCart,
} = cartController;