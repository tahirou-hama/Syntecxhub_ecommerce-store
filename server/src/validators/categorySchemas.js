import { z } from "zod";

const categoryNameSchema = z
  .string()
  .trim()
  .min(2, "Category name must contain at least 2 characters.")
  .max(80, "Category name cannot exceed 80 characters.");

const categorySlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Category slug is required.")
  .max(100, "Category slug cannot exceed 100 characters.")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Category slug must contain lowercase letters, numbers, and single hyphens.",
  );

const categoryDescriptionSchema = z
  .string()
  .trim()
  .max(500, "Category description cannot exceed 500 characters.");

export const createCategorySchema = z.object({
  name: categoryNameSchema,
  slug: categorySlugSchema.optional(),
  description: categoryDescriptionSchema.optional(),
});

export const updateCategorySchema = z
  .object({
    name: categoryNameSchema.optional(),
    slug: categorySlugSchema.optional(),
    description: categoryDescriptionSchema.optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one category field must be provided.",
  );

export const categoryIdParamsSchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i, "Invalid category ID."),
});
