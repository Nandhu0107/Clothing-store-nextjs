"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/session";
import { describeIssues, productInputSchema } from "@/lib/validators/catalog";
import { CATALOG_TAG } from "@/server/catalog";
import {
  deleteProduct as deleteProductRecord,
  ProductSaveError,
  saveProduct as saveProductRecord,
} from "@/server/admin/save-product";

export type SaveProductResult =
  | { ok: true; id: string }
  | { ok: false; errors: string[] };

/** Called by the product editor with the whole product as JSON-like data. */
export async function saveProduct(raw: unknown): Promise<SaveProductResult> {
  const admin = await requireAdmin();
  const parsed = productInputSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      errors: describeIssues(parsed.error, raw as { variants?: { color: string; size: string }[] }),
    };
  }
  try {
    const id = await saveProductRecord(parsed.data, admin.id);
    updateTag(CATALOG_TAG);
    return { ok: true, id };
  } catch (error) {
    if (error instanceof ProductSaveError) return { ok: false, errors: [error.message] };
    console.error("saveProduct failed", error);
    return { ok: false, errors: ["Something went wrong while saving. Please try again."] };
  }
}

export async function deleteProduct(id: string): Promise<{ ok: false; error: string } | void> {
  await requireAdmin();
  try {
    await deleteProductRecord(id);
  } catch (error) {
    if (error instanceof ProductSaveError) return { ok: false, error: error.message };
    throw error;
  }
  updateTag(CATALOG_TAG);
  redirect("/admin/products");
}
