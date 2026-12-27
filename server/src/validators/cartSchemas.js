import { z } from "zod";

const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid product ID.");

const quantitySchema = z
  .number()
  .int("Quantity must be an integer.")
  .min(1, "Quantity must be at least 1.")
  .safe("Quantity must be a safe integer.");

export const addCartItemSchema = z.object({
  productId: objectIdSchema,
  quantity: quantitySchema,
});

export const updateCartItemSchema = z.object({
  quantity: quantitySchema,
});

export const cartProductIdParamsSchema = z.object({
  productId: objectIdSchema,
});