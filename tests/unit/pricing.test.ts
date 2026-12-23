import { describe, expect, it } from "vitest";
import {
  codAvailability,
  evaluateCoupon,
  normalizeCouponCode,
  priceOrder,
  type CheckoutSettings,
  type CouponRule,
} from "@/lib/checkout/pricing";

const settings: CheckoutSettings = {
  freeShippingThresholdPaise: 99900,
  flatShippingFeePaise: 9900,
  codEnabled: true,
  codMaxOrderPaise: 500000,
  codFeePaise: 4900,
};

const now = new Date("2026-12-15T10:00:00Z");

function coupon(overrides: Partial<CouponRule> = {}): CouponRule {
  return {
    code: "SAVE10",
    type: "PERCENT",
    value: 10,
    minOrderPaise: 0,
    maxDiscountPaise: null,
    usageLimit: null,
    perUserLimit: null,
    usedCount: 0,
    startsAt: null,
    endsAt: null,
    isActive: true,
    ...overrides,
  };
}

const ctx = (subtotalPaise: number, userUseCount = 0) => ({ subtotalPaise, now, userUseCount });

describe("normalizeCouponCode", () => {
  it("trims and upper-cases", () => {
    expect(normalizeCouponCode("  welcome10 ")).toBe("WELCOME10");
  });
});

describe("evaluateCoupon", () => {
  it("takes a whole-paise percentage, rounded down", () => {
    expect(evaluateCoupon(coupon({ value: 15 }), ctx(99999))).toEqual({ ok: true, discountPaise: 14999 });
  });

  it("caps a percentage at the maximum discount", () => {
    expect(
      evaluateCoupon(coupon({ value: 50, maxDiscountPaise: 20000 }), ctx(100000)),
    ).toEqual({ ok: true, discountPaise: 20000 });
  });

  it("never gives a flat discount larger than the subtotal", () => {
    expect(evaluateCoupon(coupon({ type: "FLAT", value: 50000 }), ctx(30000))).toEqual({
      ok: true,
      discountPaise: 30000,
    });
  });

  it("refuses an inactive or ended coupon", () => {
    const expired = { ok: false, error: "This coupon has expired." };
    expect(evaluateCoupon(coupon({ isActive: false }), ctx(100000))).toEqual(expired);
    expect(evaluateCoupon(coupon({ endsAt: new Date("2026-12-15T09:59:59Z") }), ctx(100000))).toEqual(
      expired,
    );
  });

  it("refuses a coupon that hasn't started", () => {
    expect(evaluateCoupon(coupon({ startsAt: new Date("2026-12-16T00:00:00Z") }), ctx(100000))).toEqual({
      ok: false,
      error: "This coupon isn't active yet.",
    });
  });

  it("says how much more to add below the minimum order", () => {
    expect(evaluateCoupon(coupon({ minOrderPaise: 99900 }), ctx(60000))).toEqual({
      ok: false,
      error: "Add ₹399 more to use this coupon.",
    });
  });

  it("refuses a fully used coupon and a repeat use by the same shopper", () => {
    expect(evaluateCoupon(coupon({ usageLimit: 5, usedCount: 5 }), ctx(100000))).toEqual({
      ok: false,
      error: "This coupon has been fully used.",
    });
    expect(evaluateCoupon(coupon({ perUserLimit: 1 }), ctx(100000, 1))).toEqual({
      ok: false,
      error: "You've already used this coupon.",
    });
  });
});

describe("priceOrder", () => {
  it("charges delivery below the threshold and adds it to the total", () => {
    expect(
      priceOrder({ subtotalPaise: 59900, discountPaise: 0, paymentMethod: "PREPAID", settings }),
    ).toEqual({ subtotalPaise: 59900, discountPaise: 0, shippingPaise: 9900, codFeePaise: 0, totalPaise: 69800 });
  });

  it("gives free delivery when the amount after discount reaches the threshold exactly", () => {
    expect(
      priceOrder({ subtotalPaise: 109900, discountPaise: 10000, paymentMethod: "PREPAID", settings })
        .shippingPaise,
    ).toBe(0);
    expect(
      priceOrder({ subtotalPaise: 109900, discountPaise: 10001, paymentMethod: "PREPAID", settings })
        .shippingPaise,
    ).toBe(9900);
  });

  it("adds the COD fee only for cash on delivery", () => {
    const cod = priceOrder({ subtotalPaise: 120000, discountPaise: 0, paymentMethod: "COD", settings });
    expect(cod.codFeePaise).toBe(4900);
    expect(cod.totalPaise).toBe(124900);
  });
});

describe("codAvailability", () => {
  it("allows COD up to the limit", () => {
    expect(codAvailability(500000, settings)).toEqual({ ok: true });
  });

  it("refuses COD above the limit", () => {
    expect(codAvailability(500001, settings)).toEqual({
      ok: false,
      reason: "Cash on delivery is available for orders up to ₹5,000.",
    });
  });

  it("refuses COD when it is switched off", () => {
    expect(codAvailability(1000, { ...settings, codEnabled: false })).toEqual({
      ok: false,
      reason: "Cash on delivery isn't available right now.",
    });
  });
});
