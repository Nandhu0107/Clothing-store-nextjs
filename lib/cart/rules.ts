export const MAX_QTY_PER_ITEM = 10;

export type CartLineInput = {
  variantId: string;
  productId: string;
  productName: string;
  productSlug: string;
  size: string;
  color: string;
  colorHex: string | null;
  imageUrl: string | null;
  imageAlt: string;
  pricePaise: number;
  mrpPaise: number;
  quantity: number;
  stock: number;
  /** Product is ACTIVE and the variant is on sale. */
  available: boolean;
};

export type LineStatus = "ok" | "unavailable" | "sold_out" | "insufficient_stock";

export type CartLine = CartLineInput & { status: LineStatus; lineTotalPaise: number };

export type CartSummary = {
  lines: CartLine[];
  itemCount: number;
  subtotalPaise: number;
  mrpTotalPaise: number;
  savingsPaise: number;
  freeShippingRemainingPaise: number;
  canCheckout: boolean;
};

/** New line quantity after adding `add`, limited by stock and MAX_QTY_PER_ITEM. */
export function quantityAfterAdd(
  current: number,
  add: number,
  stock: number,
): { quantity: number; limitedBy: "stock" | "max" | null } {
  const wanted = current + add;
  const limit = Math.max(0, Math.min(MAX_QTY_PER_ITEM, stock));
  if (wanted <= limit) return { quantity: wanted, limitedBy: null };
  return { quantity: limit, limitedBy: stock < MAX_QTY_PER_ITEM ? "stock" : "max" };
}

/** Quantity when a guest bag line merges into the account bag's line. */
export function mergedQuantity(a: number, b: number): number {
  return Math.min(a + b, MAX_QTY_PER_ITEM);
}

function lineStatus(line: CartLineInput): LineStatus {
  if (!line.available) return "unavailable";
  if (line.stock <= 0) return "sold_out";
  if (line.quantity > line.stock) return "insufficient_stock";
  return "ok";
}

/**
 * Works out each line's status and the bag totals. Lines that can't be bought
 * as they are don't count towards the total, except a line asking for more
 * than is left, which counts the units still available.
 */
export function summarizeCart(
  inputs: CartLineInput[],
  opts: { freeShippingThresholdPaise: number },
): CartSummary {
  let subtotalPaise = 0;
  let mrpTotalPaise = 0;
  const lines = inputs.map((input): CartLine => {
    const status = lineStatus(input);
    const units =
      status === "ok" ? input.quantity : status === "insufficient_stock" ? input.stock : 0;
    subtotalPaise += input.pricePaise * units;
    mrpTotalPaise += input.mrpPaise * units;
    return { ...input, status, lineTotalPaise: input.pricePaise * units };
  });
  return {
    lines,
    itemCount: inputs.reduce((sum, l) => sum + l.quantity, 0),
    subtotalPaise,
    mrpTotalPaise,
    savingsPaise: mrpTotalPaise - subtotalPaise,
    freeShippingRemainingPaise: Math.max(0, opts.freeShippingThresholdPaise - subtotalPaise),
    canCheckout: lines.length > 0 && lines.every((l) => l.status === "ok"),
  };
}
