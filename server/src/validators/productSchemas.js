import { z } from "zod";

import { CURRENCY_CODES } from "../constants/currencies.js";

const productNameSchema = z
  .string()
  .trim()
  .min(2, "Product name must contain at least 2 characters.")
  .max(120, "Product name cannot exceed 120 characters.");

const productSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Product slug is required.")
  .max(150, "Product slug cannot exceed 150 characters.")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Product slug must contain lowercase letters, numbers, and single hyphens.",
  )
  .refine(
    (slug) => slug !== "manage",
    "The product slug 'manage' is reserved.",
  );

const productDescriptionSchema = z
  .string()
  .trim()
  .min(10, "Product description must contain at least 10 characters.")
  .max(5000, "Product description cannot exceed 5000 characters.");

const productSkuSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(2, "Product SKU must contain at least 2 characters.")
  .max(64, "Product SKU cannot exceed 64 characters.")
  .regex(
    /^[A-Z0-9]+(?:[-_][A-Z0-9]+)*$/,
    "Product SKU contains unsupported characters.",
  );

const productCategorySchema = z
  .string()
  .trim()
  .min(2, "Product category must contain at least 2 characters.")
  .max(80, "Product category cannot exceed 80 characters.");

const productPriceSchema = z.object({
  amount: z
    .number()
    .int("Product price amount must be an integer.")
    .min(0, "Product price cannot be negative.")
    .safe("Product price amount must be a safe integer."),

  currency: z.enum(CURRENCY_CODES, {
    error: "Unsupported product currency.",
  }),
});

const productStockSchema = z
  .number()
  .int("Stock quantity must be an integer.")
  .min(0, "Stock quantity cannot be negative.")
  .safe("Stock quantity must be a safe integer.");

const productImagesSchema = z
  .array(
    z
      .string()
      .trim()
      .url("Product image must be a valid URL.")
      .refine(
        (url) => /^https?:\/\//i.test(url),
        "Product image URL must use HTTP or HTTPS.",
      ),
  )
  .max(10, "A product cannot have more than 10 images.");

const productFields = {
  name: productNameSchema,
  slug: productSlugSchema,
  description: productDescriptionSchema,
  sku: productSkuSchema,
  category: productCategorySchema,
  price: productPriceSchema,
  stockQuantity: productStockSchema,
  images: productImagesSchema,
};

export const createProductSchema = z.object({
  ...productFields,
  images: productImagesSchema.default([]),
});

export const updateProductSchema = z
  .object(productFields)
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one product field must be provided.",
  );

const queryIntegerSchema = (fieldName, minimum, maximum) =>
  z.preprocess(
    (value) => {
      if (typeof value === "string" && value.trim() !== "") {
        return Number(value);
      }

      return value;
    },
    z
      .number()
      .int(`${fieldName} must be an integer.`)
      .min(minimum, `${fieldName} must be at least ${minimum}.`)
      .max(maximum, `${fieldName} cannot exceed ${maximum}.`)
      .safe(`${fieldName} must be a safe integer.`),
  );

export const productListQuerySchema = z
  .object({
    page: queryIntegerSchema("Page", 1, Number.MAX_SAFE_INTEGER).default(1),

    limit: queryIntegerSchema("Limit", 1, 100).default(20),

    search: z.string().trim().max(120).optional(),

    category: productCategorySchema.optional(),

    currency: z
      .enum(CURRENCY_CODES, {
        error: "Unsupported product currency.",
      })
      .optional(),

    minPrice: queryIntegerSchema(
      "Minimum price",
      0,
      Number.MAX_SAFE_INTEGER,
    ).optional(),

    maxPrice: queryIntegerSchema(
      "Maximum price",
      0,
      Number.MAX_SAFE_INTEGER,
    ).optional(),

    sortBy: z
      .enum(["createdAt", "name", "price"])
      .default("createdAt"),

    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .superRefine((data, context) => {
    if (
      (data.minPrice !== undefined ||
        data.maxPrice !== undefined ||
        data.sortBy === "price") &&
      data.currency === undefined
    ) {
      context.addIssue({
        code: "custom",
        path: ["currency"],
        message: "A currency is required when filtering or sorting by price.",
      });
    }

    if (
      data.minPrice !== undefined &&
      data.maxPrice !== undefined &&
      data.minPrice > data.maxPrice
    ) {
      context.addIssue({
        code: "custom",
        path: ["maxPrice"],
        message: "Maximum price must be greater than or equal to minimum price.",
      });
    }
  });

export const productIdParamsSchema = z.object({
  id: z
    .string()
    .regex(/^[a-f\d]{24}$/i, "Invalid product ID."),
});

export const productSlugParamsSchema = z.object({
  slug: productSlugSchema,
});
