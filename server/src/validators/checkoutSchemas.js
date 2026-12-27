import { z } from "zod";

const requiredText = (minimum, maximum, message) =>
  z.string().trim().min(minimum, message).max(maximum);

const optionalText = (maximum) =>
  z.string().trim().max(maximum).optional().default("");

export const checkoutSchema = z.object({
  shippingAddress: z.object({
    recipientName: requiredText(2, 100, "Recipient name is required."),
    phoneNumber: requiredText(5, 30, "A valid phone number is required."),
    country: requiredText(2, 100, "Country is required."),
    region: requiredText(2, 100, "Region or state is required."),
    city: requiredText(2, 100, "City is required."),
    addressLine1: requiredText(3, 200, "Address line 1 is required."),
    addressLine2: optionalText(200),
    postalCode: optionalText(30),
    deliveryInstructions: optionalText(500),
  }),
});

export const checkoutHeadersSchema = z.object({
  idempotencyKey: z
    .string()
    .regex(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      "A valid UUID v4 Idempotency-Key header is required.",
    ),
});