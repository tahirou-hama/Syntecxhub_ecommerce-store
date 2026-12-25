import authService from "../services/authService.js";

export const register = async (req, res, next) => {
  try {
    const user = await authService.register(req.body);

    res.status(201).json({
      success: true,
      message: "Account registered successfully.",
      data: {
        user,
      },
    });
  } catch (error) {
    next(error);
  }
};
