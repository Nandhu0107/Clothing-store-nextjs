"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/action-result";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import {
  categoryInputSchema,
  collectionInputSchema,
  sizeChartInputSchema,
} from "@/lib/validators/catalog";
import { CATALOG_TAG } from "@/server/catalog";

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");
const optionalId = (formData: FormData) => text(formData, "id") || undefined;

function invalid(error: z.ZodError): FormState {
  return {
    ok: false,
    message: "Please fix the highlighted fields.",
    fieldErrors: z.flattenError(error).fieldErrors,
  };
}

const slugTaken: FormState = {
  ok: false,
  message: "Please fix the highlighted fields.",
  fieldErrors: { slug: ["This URL is already used"] },
};

// ── Categories ─────────────────────────────────────────────────────────────

export async function saveCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = optionalId(formData);
  const parsed = categoryInputSchema.safeParse({
    name: text(formData, "name"),
    slug: text(formData, "slug"),
    parentId: text(formData, "parentId"),
    description: text(formData, "description"),
    position: text(formData, "position") || 0,
    isActive: formData.get("isActive") === "on",
  });
  if (!parsed.success) return invalid(parsed.error);
  const input = parsed.data;

  const clash = await db.category.findUnique({ where: { slug: input.slug }, select: { id: true } });
  if (clash && clash.id !== id) return slugTaken;

  // Categories are two levels deep (e.g. Men › T-Shirts).
  if (input.parentId) {
    if (input.parentId === id) {
      return { ok: false, fieldErrors: { parentId: ["A category can't be its own parent"] } };
    }
    const parent = await db.category.findUnique({
      where: { id: input.parentId },
      select: { parentId: true },
    });
    if (!parent || parent.parentId) {
      return { ok: false, fieldErrors: { parentId: ["Choose a top-level category"] } };
    }
    if (id && (await db.category.count({ where: { parentId: id } })) > 0) {
      return {
        ok: false,
        fieldErrors: { parentId: ["This category has sub-categories, so it must stay top-level"] },
      };
    }
  }

  if (id) {
    await db.category.update({ where: { id }, data: input });
  } else {
    await db.category.create({ data: input });
  }
  updateTag(CATALOG_TAG);
  if (!id) redirect("/admin/categories");
  return { ok: true, message: "Category saved." };
}

export async function deleteCategory(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = text(formData, "id");
  // Products and sub-categories are kept; their category link is cleared.
  await db.category.delete({ where: { id } });
  updateTag(CATALOG_TAG);
  redirect("/admin/categories");
}

// ── Collections ────────────────────────────────────────────────────────────

export async function saveCollection(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = optionalId(formData);
  const parsed = collectionInputSchema.safeParse({
    name: text(formData, "name"),
    slug: text(formData, "slug"),
    description: text(formData, "description"),
    position: text(formData, "position") || 0,
    isActive: formData.get("isActive") === "on",
  });
  if (!parsed.success) return invalid(parsed.error);

  const clash = await db.collection.findUnique({
    where: { slug: parsed.data.slug },
    select: { id: true },
  });
  if (clash && clash.id !== id) return slugTaken;

  if (id) {
    await db.collection.update({ where: { id }, data: parsed.data });
  } else {
    await db.collection.create({ data: parsed.data });
  }
  updateTag(CATALOG_TAG);
  if (!id) redirect("/admin/collections");
  return { ok: true, message: "Collection saved." };
}

export async function deleteCollection(formData: FormData): Promise<void> {
  await requireAdmin();
  await db.collection.delete({ where: { id: text(formData, "id") } });
  updateTag(CATALOG_TAG);
  redirect("/admin/collections");
}

// ── Size charts ────────────────────────────────────────────────────────────

/** "Size, Chest (in)" → ["Size", "Chest (in)"] */
const splitCells = (line: string) => line.split(",").map((cell) => cell.trim());

export async function saveSizeChart(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = optionalId(formData);
  const parsed = sizeChartInputSchema.safeParse({
    name: text(formData, "name"),
    columns: splitCells(text(formData, "columns")).filter(Boolean),
    rows: text(formData, "rows")
      .split(/\r?\n/)
      .filter((line) => line.trim())
      .map(splitCells),
  });
  if (!parsed.success) return invalid(parsed.error);

  const data = {
    name: parsed.data.name,
    data: { columns: parsed.data.columns, rows: parsed.data.rows },
  };
  if (id) {
    await db.sizeChart.update({ where: { id }, data });
  } else {
    await db.sizeChart.create({ data });
  }
  updateTag(CATALOG_TAG);
  if (!id) redirect("/admin/size-charts");
  return { ok: true, message: "Size chart saved." };
}

export async function deleteSizeChart(formData: FormData): Promise<void> {
  await requireAdmin();
  await db.sizeChart.delete({ where: { id: text(formData, "id") } });
  updateTag(CATALOG_TAG);
  redirect("/admin/size-charts");
}
