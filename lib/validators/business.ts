import { z } from "zod";
import { GST_STATE_CODES, INDIAN_STATES } from "@/lib/india";

const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

const wholeNumber = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, message)
    .transform(Number)
    .pipe(z.number().min(min, message).max(max, message));

export const businessSettingsSchema = z
  .object({
    legalName: z.string().trim().min(2, "Enter the business name").max(120),
    gstin: z
      .string()
      .trim()
      .toUpperCase()
      .transform((v) => (v === "" ? null : v))
      .refine((v) => v === null || GSTIN.test(v), "Enter a 15-character GSTIN"),
    storeState: z.string().refine((v) => INDIAN_STATES.includes(v), "Choose a state"),
    address: z.string().trim().min(10, "Enter the full address").max(300),
    contactEmail: z.email("Enter an email address"),
    contactPhone: z
      .string()
      .trim()
      .regex(/^\+?[\d\s-]{8,16}$/, "Enter a phone number"),
    grievanceOfficer: z.string().trim().min(2, "Enter a name").max(80),
    pickupPincode: z
      .string()
      .trim()
      .regex(/^[1-9]\d{5}$/, "Enter a 6-digit PIN code"),
    pickupLocation: z.string().trim().min(1, "Enter the pickup location name").max(60),
    returnWindowDays: wholeNumber(0, 30, "Enter 0 to 30 days"),
    parcelLengthCm: wholeNumber(1, 200, "Enter 1 to 200 cm"),
    parcelBreadthCm: wholeNumber(1, 200, "Enter 1 to 200 cm"),
    parcelHeightCm: wholeNumber(1, 200, "Enter 1 to 200 cm"),
  })
  .refine((s) => !s.gstin || s.gstin.slice(0, 2) === GST_STATE_CODES[s.storeState], {
    path: ["gstin"],
    message: "This GSTIN is registered in another state",
  });

export type BusinessSettings = z.output<typeof businessSettingsSchema>;
