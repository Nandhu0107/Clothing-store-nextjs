"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/action-result";
import { requireAdmin } from "@/lib/session";
import { bannerInputSchema } from "@/lib/validators/banner";
import { BANNERS_TAG, deleteBanner, saveBanner } from "@/server/banners";

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");

export async function saveBannerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = bannerInputSchema.safeParse({
    title: text(formData, "title"),
    subtitle: text(formData, "subtitle"),
    imageUrl: text(formData, "imageUrl"),
    linkUrl: text(formData, "linkUrl"),
    position: text(formData, "position") || "0",
    startsAt: text(formData, "startsAt"),
    endsAt: text(formData, "endsAt"),
    isActive: formData.get("isActive") === "on",
  });
  if (!parsed.success) {
    return { ok: false, message: "Please fix the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  await saveBanner(text(formData, "id") || undefined, parsed.data);
  updateTag(BANNERS_TAG);
  redirect("/admin/banners");
}

export async function deleteBannerAction(formData: FormData): Promise<void> {
  await requireAdmin();
  await deleteBanner(text(formData, "id"));
  updateTag(BANNERS_TAG);
  redirect("/admin/banners");
}
