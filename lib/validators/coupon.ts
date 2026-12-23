import { z } from "zod";

// Admin forms enter money in rupees and dates in India time; the database
// keeps paise and UTC instants.

const IST_OFFSET = "+05:30";

/** "1,299.50" or "1299.5" → 129950 paise. */
const rupees = z
  .string()
  .trim()
  .transform((v) => v.replace(/,/g, ""))
  .pipe(z.string().regex(/^\d+(\.\d{1,2})?$/, "Enter an amount in rupees"))
  .transform((v) => Math.round(Number(v) * 100));

const optionalRupees = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (v === "") return null;
    const parsed = rupees.safeParse(v);
    if (!parsed.success) {
      ctx.addIssue({ code: "custom", message: "Enter an amount in rupees" });
      return z.NEVER;
    }
    return parsed.data;
  });

const optionalCount = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (v === "") return null;
    if (!/^\d+$/.test(v) || Number(v) < 1) {
      ctx.addIssue({ code: "custom", message: "Enter a whole number, 1 or more" });
      return z.NEVER;
    }
    return Number(v);
  });

/** A datetime-local value read as India time. */
export const optionalIstDate = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (v === "") return null;
    const date = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? new Date(`${v}:00${IST_OFFSET}`) : null;
    if (!date || Number.isNaN(date.getTime())) {
      ctx.addIssue({ code: "custom", message: "Enter a date and time" });
      return z.NEVER;
    }
    return date;
  });

/** A date as a datetime-local value in India time ("" for none). */
export function toIstInput(date: Date | null): string {
  if (!date) return "";
  const ist = new Date(date.getTime() + 330 * 60_000);
  return ist.toISOString().slice(0, 16);
}

export const couponInputSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9-]{3,20}$/, "3–20 letters, digits or hyphens"),
    description: z
      .string()
      .trim()
      .max(120)
      .transform((v) => (v === "" ? null : v)),
    type: z.enum(["PERCENT", "FLAT"]),
    value: z.string().trim(),
    minOrder: rupees,
    maxDiscount: optionalRupees,
    usageLimit: optionalCount,
    perUserLimit: optionalCount,
    startsAt: optionalIstDate,
    endsAt: optionalIstDate,
    isActive: z.boolean(),
  })
  .transform((input, ctx) => {
    let value: number;
    if (input.type === "PERCENT") {
      value = Number(input.value);
      if (!/^\d+$/.test(input.value) || value < 1 || value > 90) {
        ctx.addIssue({ code: "custom", path: ["value"], message: "Enter a whole percent from 1 to 90" });
        return z.NEVER;
      }
    } else {
      const paise = rupees.safeParse(input.value);
      if (!paise.success || paise.data < 100) {
        ctx.addIssue({ code: "custom", path: ["value"], message: "Enter at least ₹1" });
        return z.NEVER;
      }
      value = paise.data;
    }
    if (input.startsAt && input.endsAt && input.endsAt <= input.startsAt) {
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: "Must be after the start" });
      return z.NEVER;
    }
    return {
      code: input.code,
      description: input.description,
      type: input.type,
      value,
      minOrderPaise: input.minOrder,
      maxDiscountPaise: input.maxDiscount,
      usageLimit: input.usageLimit,
      perUserLimit: input.perUserLimit,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      isActive: input.isActive,
    };
  });

export type CouponInput = z.output<typeof couponInputSchema>;

export const checkoutSettingsSchema = z
  .object({
    freeShippingThreshold: rupees,
    flatShippingFee: rupees,
    codEnabled: z.boolean(),
    codMaxOrder: rupees,
    codFee: rupees,
  })
  .transform((s) => ({
    freeShippingThresholdPaise: s.freeShippingThreshold,
    flatShippingFeePaise: s.flatShippingFee,
    codEnabled: s.codEnabled,
    codMaxOrderPaise: s.codMaxOrder,
    codFeePaise: s.codFee,
  }));
