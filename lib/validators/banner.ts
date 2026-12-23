import { z } from "zod";
import { optionalIstDate } from "@/lib/validators/coupon";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v));

/** Same-site paths ("/c/men", not "//host") or https URLs only. */
const safeLink = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\/(?!\/)/.test(v) || /^https:\/\/[^\s]+$/.test(v), "Use a store path like /c/men or an https:// link")
  .transform((v) => (v === "" ? null : v));

export const bannerInputSchema = z
  .object({
    title: optionalText(80),
    subtitle: optionalText(160),
    imageUrl: z
      .string()
      .trim()
      .refine((v) => /^\/media\/[\w./-]+$/.test(v) && !v.includes(".."), "Upload an image"),
    linkUrl: safeLink,
    position: z
      .string()
      .trim()
      .regex(/^\d{1,2}$/, "0 to 99")
      .transform(Number),
    startsAt: optionalIstDate,
    endsAt: optionalIstDate,
    isActive: z.boolean(),
  })
  .refine((b) => !b.startsAt || !b.endsAt || b.endsAt > b.startsAt, { path: ["endsAt"], message: "Must be after the start" });

export type BannerInput = z.output<typeof bannerInputSchema>;
