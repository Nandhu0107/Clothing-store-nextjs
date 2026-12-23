import { describe, expect, it } from "vitest";
import {
  MAX_QTY_PER_ITEM,
  mergedQuantity,
  quantityAfterAdd,
  summarizeCart,
  type CartLineInput,
} from "@/lib/cart/rules";

const line = (overrides: Partial<CartLineInput> = {}): CartLineInput => ({
  variantId: "v1",
  productId: "p1",
  productName: "Oxford Shirt",
  productSlug: "oxford-shirt",
  size: "M",
  color: "Sky",
  colorHex: "#9fc5e8",
  imageUrl: null,
  imageAlt: "Oxford Shirt",
  pricePaise: 129900,
  mrpPaise: 199900,
  quantity: 1,
  stock: 10,
  available: true,
  ...overrides,
});

const opts = { freeShippingThresholdPaise: 99900 };

describe("quantityAfterAdd", () => {
  it("adds to the current quantity", () => {
    expect(quantityAfterAdd(1, 2, 20)).toEqual({ quantity: 3, limitedBy: null });
  });

  it("stops at the stock left", () => {
    expect(quantityAfterAdd(2, 5, 4)).toEqual({ quantity: 4, limitedBy: "stock" });
  });

  it("stops at the per-item maximum", () => {
    expect(quantityAfterAdd(8, 5, 50)).toEqual({ quantity: MAX_QTY_PER_ITEM, limitedBy: "max" });
  });

  it("returns 0 when nothing is in stock", () => {
    expect(quantityAfterAdd(0, 1, 0)).toEqual({ quantity: 0, limitedBy: "stock" });
  });
});

describe("mergedQuantity", () => {
  it("adds the two quantities up to the per-item maximum", () => {
    expect(mergedQuantity(2, 3)).toBe(5);
    expect(mergedQuantity(7, 6)).toBe(MAX_QTY_PER_ITEM);
  });
});

describe("summarizeCart", () => {
  it("totals price, MRP, savings and units for available lines", () => {
    const summary = summarizeCart(
      [line({ quantity: 2 }), line({ variantId: "v2", pricePaise: 59900, mrpPaise: 59900 })],
      opts,
    );
    expect(summary.subtotalPaise).toBe(2 * 129900 + 59900);
    expect(summary.mrpTotalPaise).toBe(2 * 199900 + 59900);
    expect(summary.savingsPaise).toBe(2 * 70000);
    expect(summary.itemCount).toBe(3);
    expect(summary.canCheckout).toBe(true);
    expect(summary.lines.map((l) => l.status)).toEqual(["ok", "ok"]);
  });

  it("flags sold-out and unavailable lines and leaves them out of the total", () => {
    const summary = summarizeCart(
      [
        line(),
        line({ variantId: "v2", stock: 0 }),
        line({ variantId: "v3", available: false }),
      ],
      opts,
    );
    expect(summary.lines.map((l) => l.status)).toEqual(["ok", "sold_out", "unavailable"]);
    expect(summary.subtotalPaise).toBe(129900);
    expect(summary.canCheckout).toBe(false);
  });

  it("counts only the stock left when a line asks for more", () => {
    const summary = summarizeCart([line({ quantity: 5, stock: 2 })], opts);
    expect(summary.lines[0]!.status).toBe("insufficient_stock");
    expect(summary.lines[0]!.lineTotalPaise).toBe(2 * 129900);
    expect(summary.subtotalPaise).toBe(2 * 129900);
    expect(summary.canCheckout).toBe(false);
  });

  it("says how much more is needed for free delivery", () => {
    expect(
      summarizeCart([line({ pricePaise: 59900, mrpPaise: 59900 })], opts).freeShippingRemainingPaise,
    ).toBe(40000);
    expect(summarizeCart([line()], opts).freeShippingRemainingPaise).toBe(0);
  });

  it("cannot check out an empty bag", () => {
    const summary = summarizeCart([], opts);
    expect(summary).toMatchObject({ itemCount: 0, subtotalPaise: 0, canCheckout: false });
  });
});
