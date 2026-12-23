import { sizeRank } from "./sizes";

export type ColorOption = { name: string; hex: string };

export type VariantRow = {
  /** Database id; absent for rows not saved yet. */
  id?: string;
  sku: string;
  size: string;
  color: string;
  colorHex: string | null;
  pricePaise: number;
  mrpPaise: number;
  stock: number;
  /** Stock when the editor loaded; the server applies `stock - originalStock`. */
  originalStock: number;
  weightGrams: number;
  isActive: boolean;
};

export type VariantDefaults = {
  pricePaise: number;
  mrpPaise: number;
  stock: number;
  weightGrams: number;
};

/** First letters of each word: "Classic Crew Neck T-Shirt" → "CCNTS" (max 6). */
export function skuPrefix(productName: string): string {
  const letters = productName
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((word) => word[0])
    .join("");
  return (letters || "SKU").slice(0, 6);
}

/** "Sky Blue" → "SKYB" style code: letters only, up to 4 characters. */
export function colorCode(colorName: string): string {
  const clean = colorName.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return (clean || "CLR").slice(0, 4);
}

export function makeSku(prefix: string, color: string, size: string): string {
  const sizePart = size.toUpperCase().replace(/[^A-Z0-9]/g, "") || "OS";
  return `${prefix}-${colorCode(color)}-${sizePart}`;
}

const key = (color: string, size: string) =>
  `${color.trim().toLowerCase()}|${size.trim().toLowerCase()}`;

/**
 * Builds one row per colour × size. Existing rows for the same colour/size
 * are kept as they are (so edited prices and stock survive); new
 * combinations get the defaults. Rows for colours/sizes no longer listed are
 * dropped. Result is ordered by colour (as listed), then size.
 */
export function buildVariantMatrix(args: {
  productName: string;
  sizes: string[];
  colors: ColorOption[];
  defaults: VariantDefaults;
  existing: VariantRow[];
}): VariantRow[] {
  const { productName, sizes, colors, defaults, existing } = args;
  const prefix = skuPrefix(productName);
  const byKey = new Map(existing.map((row) => [key(row.color, row.size), row]));
  const usedSkus = new Set<string>();
  const rows: VariantRow[] = [];

  const orderedSizes = [...new Set(sizes.map((s) => s.trim()).filter(Boolean))]
    .map((size, index) => ({ size, index }))
    .sort((a, b) => sizeRank(a.size) - sizeRank(b.size) || a.index - b.index)
    .map(({ size }) => size);

  const seenColors = new Set<string>();
  for (const color of colors) {
    const name = color.name.trim();
    if (!name || seenColors.has(name.toLowerCase())) continue;
    seenColors.add(name.toLowerCase());

    for (const size of orderedSizes) {
      const existingRow = byKey.get(key(name, size));
      if (existingRow) {
        rows.push({ ...existingRow, color: name, colorHex: color.hex });
        usedSkus.add(existingRow.sku);
        continue;
      }
      let sku = makeSku(prefix, name, size);
      for (let n = 2; usedSkus.has(sku); n++) sku = `${makeSku(prefix, name, size)}-${n}`;
      usedSkus.add(sku);
      rows.push({
        sku,
        size,
        color: name,
        colorHex: color.hex,
        pricePaise: defaults.pricePaise,
        mrpPaise: defaults.mrpPaise,
        stock: defaults.stock,
        originalStock: 0,
        weightGrams: defaults.weightGrams,
        isActive: true,
      });
    }
  }
  return rows;
}

/** Lowest price among active variants, or 0 when there are none. */
export function minActivePrice(
  variants: { pricePaise: number; isActive: boolean }[],
): number {
  const prices = variants.filter((v) => v.isActive).map((v) => v.pricePaise);
  return prices.length ? Math.min(...prices) : 0;
}
