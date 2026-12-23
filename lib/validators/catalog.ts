import { z } from "zod";
import { SLUG_PATTERN } from "@/lib/slug";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable();

const slug = z
  .string()
  .trim()
  .min(1, "Required")
  .max(120)
  .regex(SLUG_PATTERN, "Use lowercase letters, numbers and hyphens only");

const idOrNull = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable();

// ── Categories, collections, size charts (simple forms) ─────────────────────

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1, "Required").max(80),
  slug,
  parentId: idOrNull,
  description: optionalText(1000),
  position: z.coerce.number().int().min(0).max(9999).default(0),
  isActive: z.boolean(),
});
export type CategoryInput = z.infer<typeof categoryInputSchema>;

export const collectionInputSchema = z.object({
  name: z.string().trim().min(1, "Required").max(80),
  slug,
  description: optionalText(1000),
  position: z.coerce.number().int().min(0).max(9999).default(0),
  isActive: z.boolean(),
});
export type CollectionInput = z.infer<typeof collectionInputSchema>;

export const sizeChartInputSchema = z
  .object({
    name: z.string().trim().min(1, "Required").max(80),
    columns: z.array(z.string().trim().min(1).max(40)).min(2, "Add at least 2 columns").max(10),
    rows: z.array(z.array(z.string().trim().max(40))).min(1, "Add at least 1 row").max(30),
  })
  .superRefine((chart, ctx) => {
    chart.rows.forEach((row, i) => {
      if (row.length !== chart.columns.length) {
        ctx.addIssue({
          code: "custom",
          path: ["rows"],
          message: `Row ${i + 1} has ${row.length} values but there are ${chart.columns.length} columns`,
        });
      }
    });
  });
export type SizeChartInput = z.infer<typeof sizeChartInputSchema>;

// ── Products ────────────────────────────────────────────────────────────────

const MAX_PRICE_PAISE = 10_00_000_00; // ₹10 lakh

export const variantInputSchema = z
  .object({
    id: z.string().optional(),
    sku: z
      .string()
      .trim()
      .min(1, "SKU required")
      .max(64)
      .regex(/^[A-Za-z0-9._-]+$/, "SKU: letters, numbers, - . _ only"),
    size: z.string().trim().min(1).max(20),
    color: z.string().trim().min(1).max(40),
    colorHex: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .nullable(),
    pricePaise: z.number().int().min(100, "Price must be at least ₹1").max(MAX_PRICE_PAISE),
    mrpPaise: z.number().int().min(100).max(MAX_PRICE_PAISE),
    stock: z.number().int().min(0, "Stock can't be negative").max(1_000_000),
    originalStock: z.number().int().min(0),
    weightGrams: z.number().int().min(1).max(50_000),
    isActive: z.boolean(),
  })
  .refine((v) => v.mrpPaise >= v.pricePaise, {
    message: "MRP can't be lower than the selling price",
    path: ["mrpPaise"],
  });

export const imageInputSchema = z.object({
  id: z.string().optional(),
  url: z
    .string()
    .max(500)
    .refine((u) => u.startsWith("/media/") || u.startsWith("https://"), "Invalid image URL"),
  alt: z.string().trim().max(200),
  color: z.string().trim().max(40).nullable(),
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
});

export const productInputSchema = z
  .object({
    id: z.string().optional(),
    name: z.string().trim().min(2, "Name is too short").max(150),
    slug,
    description: z.string().trim().max(5000),
    brand: optionalText(80),
    material: optionalText(200),
    careInstructions: optionalText(500),
    fit: optionalText(80),
    gender: z.enum(["MEN", "WOMEN", "UNISEX", "KIDS"]).nullable(),
    status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]),
    hsnCode: z
      .string()
      .trim()
      .regex(/^(\d{4}|\d{6}|\d{8})?$/, "HSN code is 4, 6 or 8 digits")
      .transform((v) => (v === "" ? null : v))
      .nullable(),
    gstRateBps: z.number().int().min(0).max(10_000),
    isFeatured: z.boolean(),
    categoryId: idOrNull,
    sizeChartId: idOrNull,
    collectionIds: z.array(z.string()).max(50),
    variants: z.array(variantInputSchema).max(400),
    images: z.array(imageInputSchema).max(40),
  })
  .superRefine((p, ctx) => {
    const skus = new Set<string>();
    const combos = new Set<string>();
    p.variants.forEach((v, i) => {
      const sku = v.sku.toUpperCase();
      if (skus.has(sku)) {
        ctx.addIssue({ code: "custom", path: ["variants", i, "sku"], message: `Duplicate SKU ${v.sku}` });
      }
      skus.add(sku);
      const combo = `${v.color.toLowerCase()}|${v.size.toLowerCase()}`;
      if (combos.has(combo)) {
        ctx.addIssue({
          code: "custom",
          path: ["variants", i, "size"],
          message: `${v.color} / ${v.size} appears twice`,
        });
      }
      combos.add(combo);
    });
    if (p.status === "ACTIVE" && !p.variants.some((v) => v.isActive)) {
      ctx.addIssue({
        code: "custom",
        path: ["status"],
        message: "Add at least one active variant before publishing",
      });
    }
  });

export type ProductInput = z.infer<typeof productInputSchema>;

/** Readable list of problems for the product editor. */
export function describeIssues(error: z.ZodError, input?: { variants?: { color: string; size: string }[] }): string[] {
  return error.issues.slice(0, 10).map((issue) => {
    const [first, index] = issue.path;
    if (first === "variants" && typeof index === "number") {
      const v = input?.variants?.[index];
      return v ? `${v.color} / ${v.size}: ${issue.message}` : `Variant ${index + 1}: ${issue.message}`;
    }
    if (first === "images" && typeof index === "number") {
      return `Image ${index + 1}: ${issue.message}`;
    }
    return issue.path.length ? `${String(first)}: ${issue.message}` : issue.message;
  });
}
