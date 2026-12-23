import { describe, expect, it } from "vitest";
import { sizeRank, sortSizes } from "@/lib/catalog/sizes";
import {
  buildVariantMatrix,
  colorCode,
  makeSku,
  minActivePrice,
  skuPrefix,
  type VariantRow,
} from "@/lib/catalog/variants";
import { slugify, SLUG_PATTERN } from "@/lib/slug";

describe("slugify", () => {
  it("makes URL-safe slugs", () => {
    expect(slugify("Men's Slim-Fit Jeans (Blue)")).toBe("mens-slim-fit-jeans-blue");
    expect(slugify("  Café & Co.  ")).toBe("cafe-and-co");
    expect(slugify("Kurta—Festive  Edit")).toBe("kurta-festive-edit");
  });

  it("returns something matching SLUG_PATTERN or empty", () => {
    for (const input of ["Hello World", "***", "Ünïcödé Tee", "100% Cotton"]) {
      const slug = slugify(input);
      expect(slug === "" || SLUG_PATTERN.test(slug)).toBe(true);
    }
  });

  it("limits length without a trailing hyphen", () => {
    const slug = slugify(`${"a".repeat(119)} b`);
    expect(slug.length).toBeLessThanOrEqual(120);
    expect(slug.endsWith("-")).toBe(false);
  });
});

describe("sizes", () => {
  it("orders letter sizes, then free size, then numeric", () => {
    expect(sortSizes(["XL", "32", "S", "Free Size", "M", "28", "XXL", "XS"])).toEqual([
      "XS",
      "S",
      "M",
      "XL",
      "XXL",
      "Free Size",
      "28",
      "32",
    ]);
  });

  it("treats 2XL and XXL the same and is case-insensitive", () => {
    expect(sizeRank("2xl")).toBe(sizeRank("XXL"));
    expect(sizeRank(" m ")).toBe(sizeRank("M"));
  });

  it("keeps unknown sizes in their original order at the end", () => {
    expect(sortSizes(["Tall", "S", "Petite"])).toEqual(["S", "Tall", "Petite"]);
  });
});

describe("SKUs", () => {
  it("builds readable SKUs", () => {
    expect(skuPrefix("Classic Crew Neck T-Shirt")).toBe("CCNTS");
    expect(skuPrefix("!!!")).toBe("SKU");
    expect(colorCode("Sky Blue")).toBe("SKYB");
    expect(makeSku("CCNTS", "Black", "XL")).toBe("CCNTS-BLAC-XL");
    expect(makeSku("CCNTS", "Black", "Free Size")).toBe("CCNTS-BLAC-FREESIZE");
  });
});

const defaults = { pricePaise: 79900, mrpPaise: 99900, stock: 10, weightGrams: 250 };

describe("buildVariantMatrix", () => {
  it("creates one row per colour × size, sizes in size order", () => {
    const rows = buildVariantMatrix({
      productName: "Oxford Shirt",
      sizes: ["L", "S", "M"],
      colors: [
        { name: "White", hex: "#ffffff" },
        { name: "Navy", hex: "#1f2a44" },
      ],
      defaults,
      existing: [],
    });
    expect(rows.map((r) => `${r.color}/${r.size}`)).toEqual([
      "White/S",
      "White/M",
      "White/L",
      "Navy/S",
      "Navy/M",
      "Navy/L",
    ]);
    expect(rows[0]).toMatchObject({
      sku: "OS-WHIT-S",
      pricePaise: 79900,
      mrpPaise: 99900,
      stock: 10,
      originalStock: 0,
      isActive: true,
    });
    expect(new Set(rows.map((r) => r.sku)).size).toBe(rows.length);
  });

  it("keeps existing rows and drops combinations no longer listed", () => {
    const existing: VariantRow[] = [
      {
        id: "v1",
        sku: "OS-WHIT-M",
        size: "M",
        color: "White",
        colorHex: "#ffffff",
        pricePaise: 89900,
        mrpPaise: 99900,
        stock: 3,
        originalStock: 3,
        weightGrams: 250,
        isActive: true,
      },
      {
        id: "v2",
        sku: "OS-WHIT-XXL",
        size: "XXL",
        color: "White",
        colorHex: "#ffffff",
        pricePaise: 89900,
        mrpPaise: 99900,
        stock: 1,
        originalStock: 1,
        weightGrams: 250,
        isActive: true,
      },
    ];
    const rows = buildVariantMatrix({
      productName: "Oxford Shirt",
      sizes: ["M", "L"],
      colors: [{ name: "white", hex: "#fafafa" }],
      defaults,
      existing,
    });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ id: "v1", pricePaise: 89900, stock: 3, colorHex: "#fafafa" });
    expect(rows[1]).toMatchObject({ size: "L", stock: 10 });
    expect(rows.some((r) => r.id === "v2")).toBe(false);
  });

  it("ignores blank and duplicate colours and sizes", () => {
    const rows = buildVariantMatrix({
      productName: "Tee",
      sizes: ["M", " M ", ""],
      colors: [
        { name: "Black", hex: "#000000" },
        { name: "black", hex: "#111111" },
        { name: " ", hex: "#ffffff" },
      ],
      defaults,
      existing: [],
    });
    expect(rows).toHaveLength(1);
  });

  it("avoids SKU clashes between similar colours", () => {
    const rows = buildVariantMatrix({
      productName: "Tee",
      sizes: ["M"],
      colors: [
        { name: "Blue", hex: "#0000ff" },
        { name: "Blue Grey", hex: "#667788" },
      ],
      defaults,
      existing: [],
    });
    expect(rows.map((r) => r.sku)).toEqual(["T-BLUE-M", "T-BLUE-M-2"]);
  });
});

describe("minActivePrice", () => {
  it("ignores inactive variants", () => {
    expect(
      minActivePrice([
        { pricePaise: 50000, isActive: false },
        { pricePaise: 79900, isActive: true },
        { pricePaise: 89900, isActive: true },
      ]),
    ).toBe(79900);
    expect(minActivePrice([])).toBe(0);
  });
});
