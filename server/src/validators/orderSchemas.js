import { z } from "zod";

const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
];

export const orderListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(ORDER_STATUSES).optional(),
});

export const orderIdParamsSchema = z.object({
  id: z
    .string()
    .regex(/^[a-f\d]{24}$/i, "A valid order ID is required."),
});

export const orderStatusSchema = z.object({
  status: z.enum([
    "confirmed",
    "processing",
    "shipped",
    "delivered",
  ]),
});