import { formatINR } from "@/lib/money";

// Checkout pricing rules. Pure functions: the server feeds them values read
// from the database, so prices from the browser are never used.

export type CheckoutSettings = {
  freeShippingThresholdPaise: number;
  flatShippingFeePaise: number;
  codEnabled: boolean;
  codMaxOrderPaise: number;
  codFeePaise: number;
};

export type CouponRule = {
  code: string;
  type: "PERCENT" | "FLAT";
  /** PERCENT: whole percent (10 = 10%). FLAT: paise. */
  value: number;
  minOrderPaise: number;
  maxDiscountPaise: number | null;
  usageLimit: number | null;
  perUserLimit: number | null;
  usedCount: number;
  startsAt: Date | null;
  endsAt: Date | null;
  isActive: boolean;
};

export type PaymentMethodChoice = "PREPAID" | "COD";

export type OrderTotals = {
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  codFeePaise: number;
  totalPaise: number;
};

export function normalizeCouponCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function evaluateCoupon(
  coupon: CouponRule,
  ctx: { subtotalPaise: number; now: Date; userUseCount: number },
): { ok: true; discountPaise: number } | { ok: false; error: string } {
  if (!coupon.isActive || (coupon.endsAt && ctx.now > coupon.endsAt)) {
    return { ok: false, error: "This coupon has expired." };
  }
  if (coupon.startsAt && ctx.now < coupon.startsAt) {
    return { ok: false, error: "This coupon isn't active yet." };
  }
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
    return { ok: false, error: "This coupon has been fully used." };
  }
  if (coupon.perUserLimit !== null && ctx.userUseCount >= coupon.perUserLimit) {
    return { ok: false, error: "You've already used this coupon." };
  }
  if (ctx.subtotalPaise < coupon.minOrderPaise) {
    const short = coupon.minOrderPaise - ctx.subtotalPaise;
    return { ok: false, error: `Add ${formatINR(short)} more to use this coupon.` };
  }

  let discount =
    coupon.type === "PERCENT"
      ? Math.floor((ctx.subtotalPaise * coupon.value) / 100)
      : coupon.value;
  if (coupon.maxDiscountPaise !== null) discount = Math.min(discount, coupon.maxDiscountPaise);
  return { ok: true, discountPaise: Math.max(0, Math.min(discount, ctx.subtotalPaise)) };
}

export function priceOrder(input: {
  subtotalPaise: number;
  discountPaise: number;
  paymentMethod: PaymentMethodChoice;
  settings: CheckoutSettings;
}): OrderTotals {
  const { subtotalPaise, discountPaise, paymentMethod, settings } = input;
  const afterDiscount = subtotalPaise - discountPaise;
  const shippingPaise =
    afterDiscount >= settings.freeShippingThresholdPaise ? 0 : settings.flatShippingFeePaise;
  const codFeePaise = paymentMethod === "COD" ? settings.codFeePaise : 0;
  return {
    subtotalPaise,
    discountPaise,
    shippingPaise,
    codFeePaise,
    totalPaise: afterDiscount + shippingPaise + codFeePaise,
  };
}

export function codAvailability(
  totalPaise: number,
  settings: CheckoutSettings,
): { ok: true } | { ok: false; reason: string } {
  if (!settings.codEnabled) {
    return { ok: false, reason: "Cash on delivery isn't available right now." };
  }
  if (totalPaise > settings.codMaxOrderPaise) {
    return {
      ok: false,
      reason: `Cash on delivery is available for orders up to ${formatINR(settings.codMaxOrderPaise)}.`,
    };
  }
  return { ok: true };
}
