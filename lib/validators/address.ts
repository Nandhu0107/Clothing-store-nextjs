import { z } from "zod";
import { INDIAN_STATES } from "@/lib/india";

const optionalLine = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

/** "+91 98765 43210", "09876543210" → "9876543210". */
const indianMobile = z
  .string()
  .transform((v) => v.replace(/[\s()-]/g, "").replace(/^(\+91|91(?=\d{10}$)|0(?=\d{10}$))/, ""))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number"));

export const addressSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the full name").max(80),
  phone: indianMobile,
  line1: z.string().trim().min(3, "Enter the house number and street").max(120),
  line2: optionalLine(120),
  landmark: optionalLine(80),
  city: z.string().trim().min(2, "Enter the city").max(60),
  state: z
    .string()
    .trim()
    .refine((v) => INDIAN_STATES.includes(v), "Choose a state"),
  pincode: z
    .string()
    .transform((v) => v.replace(/\s/g, ""))
    .pipe(z.string().regex(/^[1-9]\d{5}$/, "Enter a 6-digit PIN code")),
});

export type AddressInput = z.infer<typeof addressSchema>;
