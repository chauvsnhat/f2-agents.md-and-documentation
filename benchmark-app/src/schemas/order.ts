import { z } from "zod";

export const CheckoutCustomerSchema = z.object({
  customerName: z.string().trim().min(2, "Customer name must be at least 2 characters"),
  customerEmail: z.string().trim().email("Valid email address is required"),
  couponCode: z.string().trim().optional(),
});

export type CheckoutCustomerInput = z.infer<typeof CheckoutCustomerSchema>;

