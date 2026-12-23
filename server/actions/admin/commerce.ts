"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/action-result";
import { requireAdmin } from "@/lib/session";
import { checkoutSettingsSchema, couponInputSchema } from "@/lib/validators/coupon";
import { deleteCoupon, saveCoupon } from "@/server/admin/coupons";
import { saveCheckoutSettings } from "@/server/admin/settings";

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");

function invalid(error: z.ZodError): FormState {
  return {
    ok: false,
    message: "Please fix the highlighted fields.",
    fieldErrors: z.flattenError(error).fieldErrors,
  };
}

export async function saveCouponAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = couponInputSchema.safeParse({
    code: text(formData, "code"),
    description: text(formData, "description"),
    type: text(formData, "type"),
    value: text(formData, "value"),
    minOrder: text(formData, "minOrder") || "0",
    maxDiscount: text(formData, "maxDiscount"),
    usageLimit: text(formData, "usageLimit"),
    perUserLimit: text(formData, "perUserLimit"),
    startsAt: text(formData, "startsAt"),
    endsAt: text(formData, "endsAt"),
    isActive: formData.get("isActive") === "on",
  });
  if (!parsed.success) return invalid(parsed.error);
  const result = await saveCoupon(text(formData, "id") || undefined, parsed.data);
  if (!result.ok) {
    return { ok: false, message: "Please fix the highlighted fields.", fieldErrors: { code: ["This code is already used"] } };
  }
  redirect("/admin/coupons");
}

export async function deleteCouponAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = text(formData, "id");
  if (id) await deleteCoupon(id);
  redirect("/admin/coupons");
}

export async function saveSettingsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = checkoutSettingsSchema.safeParse({
    freeShippingThreshold: text(formData, "freeShippingThreshold"),
    flatShippingFee: text(formData, "flatShippingFee"),
    codEnabled: formData.get("codEnabled") === "on",
    codMaxOrder: text(formData, "codMaxOrder"),
    codFee: text(formData, "codFee"),
  });
  if (!parsed.success) return invalid(parsed.error);
  await saveCheckoutSettings(parsed.data);
  return { ok: true, message: "Settings saved." };
}
