import { describe, expect, it } from "vitest";
import {
  describeIssues,
  productInputSchema,
  sizeChartInputSchema,
} from "@/lib/validators/catalog";

const variant = (overrides: Record<string, unknown> = {}) => ({
  sku: "OS-WHIT-M",
  size: "M",
  color: "White",
  colorHex: "#ffffff",
  pricePaise: 79900,
  mrpPaise: 99900,
  stock: 5,
  originalStock: 0,
  weightGrams: 250,
  isActive: true,
  ...overrides,
});

const product = (overrides: Record<string, unknown> = {}) => ({
  name: "Oxford Shirt",
  slug: "oxford-shirt",
  description: "",
  brand: "",
  material: "100% cotton",
  careInstructions: "",
  fit: "",
  gender: null,
  status: "ACTIVE",
  hsnCode: "6205",
  gstRateBps: 500,
  isFeatured: false,
  categoryId: "",
  sizeChartId: "",
  collectionIds: [],
  variants: [variant()],
  images: [],
  ...overrides,
});

describe("productInputSchema", () => {
  it("accepts a valid product and turns blanks into null", () => {
    const parsed = productInputSchema.parse(product());
    expect(parsed.brand).toBeNull();
    expect(parsed.categoryId).toBeNull();
    expect(parsed.material).toBe("100% cotton");
  });

  it("rejects MRP below price, bad slugs and bad HSN codes", () => {
    const result = productInputSchema.safeParse(
      product({ slug: "Oxford Shirt", hsnCode: "61", variants: [variant({ mrpPaise: 100 })] }),
    );
    expect(result.success).toBe(false);
    const messages = describeIssues(result.error!, product({ variants: [variant()] }));
    expect(messages.join("\n")).toMatch(/White \/ M: MRP can't be lower/);
    expect(messages.join("\n")).toMatch(/HSN code is 4, 6 or 8 digits/);
    expect(messages.join("\n")).toMatch(/slug: Use lowercase/);
  });

  it("rejects duplicate SKUs (any case) and duplicate colour/size", () => {
    const result = productInputSchema.safeParse(
      product({
        variants: [variant(), variant({ sku: "os-whit-m", color: "white" })],
      }),
    );
    expect(result.success).toBe(false);
    const messages = result.error!.issues.map((i) => i.message);
    expect(messages).toContain("Duplicate SKU os-whit-m");
    expect(messages).toContain("white / M appears twice");
  });

  it("requires an active variant to publish", () => {
    const active = productInputSchema.safeParse(product({ variants: [] }));
    expect(active.success).toBe(false);
    const draft = productInputSchema.safeParse(product({ status: "DRAFT", variants: [] }));
    expect(draft.success).toBe(true);
  });

  it("only accepts uploaded or https image URLs", () => {
    const image = { url: "javascript:alert(1)", alt: "", color: null, width: null, height: null };
    expect(productInputSchema.safeParse(product({ images: [image] })).success).toBe(false);
    expect(
      productInputSchema.safeParse(product({ images: [{ ...image, url: "/media/products/a.webp" }] }))
        .success,
    ).toBe(true);
  });

  it("rejects fractional paise and negative stock", () => {
    expect(productInputSchema.safeParse(product({ variants: [variant({ pricePaise: 799.5 })] })).success).toBe(false);
    expect(productInputSchema.safeParse(product({ variants: [variant({ stock: -1 })] })).success).toBe(false);
  });
});

describe("sizeChartInputSchema", () => {
  it("requires every row to match the columns", () => {
    expect(
      sizeChartInputSchema.safeParse({
        name: "Tops",
        columns: ["Size", "Chest"],
        rows: [["M", "40"], ["L", "42"]],
      }).success,
    ).toBe(true);
    expect(
      sizeChartInputSchema.safeParse({
        name: "Tops",
        columns: ["Size", "Chest"],
        rows: [["M", "40", "28"]],
      }).success,
    ).toBe(false);
  });
});
