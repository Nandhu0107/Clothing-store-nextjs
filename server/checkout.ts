import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { summarizeCart, type CartSummary } from "@/lib/cart/rules";
import {
  codAvailability,
  evaluateCoupon,
  normalizeCouponCode,
  priceOrder,
  type OrderTotals,
  type PaymentMethodChoice,
} from "@/lib/checkout/pricing";
import { db } from "@/lib/db";
import { expireOrderStock } from "@/server/stock-cache";
import { getAddress } from "@/server/addresses";
import { getCartSummary, lineSelect, toLineInput } from "@/server/cart";
import { getGateway, type Gateway } from "@/server/payments/gateway";
import { getCheckoutSettings } from "@/server/settings";

// Turning a bag into an order. Prices, discounts and totals are worked out
// here from the database; the browser only says what it chose and the total
// it showed, and a different total is refused.

/** How long an unpaid online order holds its stock. */
export const PAYMENT_WINDOW_MS = 30 * 60_000;

type Tx = Prisma.TransactionClient;

export type CouponOutcome =
  | { code: string; discountPaise: number }
  | { code: string; error: string }
  | null;

export type CheckoutQuote = {
  cart: CartSummary;
  totals: OrderTotals;
  coupon: CouponOutcome;
  cod: { ok: true } | { ok: false; reason: string };
  onlinePayment: boolean;
};

export type PlaceOrderInput = {
  addressId: string;
  couponCode?: string | null;
  paymentMethod: PaymentMethodChoice;
  expectedTotalPaise: number;
};

export type PaymentStart = {
  kind: Gateway["kind"];
  keyId: string;
  gatewayOrderId: string;
  amountPaise: number;
};

export type PlaceOrderResult =
  | { ok: true; orderId: string; orderNumber: number; payment: PaymentStart | null }
  | { ok: false; error: string };

/** Thrown inside a transaction to roll it back with a message for the shopper. */
class CheckoutError extends Error {}

const PRICE_CHANGED = "Prices have changed. Please check your order again.";
const NEEDS_ATTENTION = "Some items in your bag need your attention.";

/** Coupon discount for this shopper and subtotal, or why it can't be used. */
async function applyCoupon(
  client: Tx | typeof db,
  rawCode: string | null | undefined,
  userId: string,
  subtotalPaise: number,
  now: Date,
): Promise<{ outcome: CouponOutcome; couponId: string | null }> {
  const code = rawCode ? normalizeCouponCode(rawCode) : "";
  if (!code) return { outcome: null, couponId: null };
  const coupon = await client.coupon.findUnique({ where: { code } });
  if (!coupon) return { outcome: { code, error: "That coupon code isn't valid." }, couponId: null };
  const userUseCount = await client.couponUsage.count({ where: { couponId: coupon.id, userId } });
  const result = evaluateCoupon(coupon, { subtotalPaise, now, userUseCount });
  return result.ok
    ? { outcome: { code, discountPaise: result.discountPaise }, couponId: coupon.id }
    : { outcome: { code, error: result.error }, couponId: null };
}

const discountOf = (outcome: CouponOutcome) =>
  outcome && "discountPaise" in outcome ? outcome.discountPaise : 0;

/** What the checkout page shows: bag, totals, coupon result, COD availability. */
export async function getCheckoutQuote(
  userId: string,
  input: { paymentMethod: PaymentMethodChoice; couponCode?: string | null },
  now = new Date(),
): Promise<CheckoutQuote> {
  const [cart, settings] = await Promise.all([getCartSummary({ userId }), getCheckoutSettings()]);
  const { outcome } = await applyCoupon(db, input.couponCode, userId, cart.subtotalPaise, now);
  const discountPaise = discountOf(outcome);
  const totals = priceOrder({
    subtotalPaise: cart.subtotalPaise,
    discountPaise,
    paymentMethod: input.paymentMethod,
    settings,
  });
  const codTotal = priceOrder({ subtotalPaise: cart.subtotalPaise, discountPaise, paymentMethod: "COD", settings });
  return {
    cart,
    totals,
    coupon: outcome,
    cod: codAvailability(codTotal.totalPaise, settings),
    onlinePayment: getGateway() !== null,
  };
}

const checkoutLineSelect = {
  ...lineSelect,
  variant: {
    select: {
      ...lineSelect.variant.select,
      sku: true,
      product: {
        select: { ...lineSelect.variant.select.product.select, hsnCode: true, gstRateBps: true },
      },
    },
  },
} satisfies Prisma.CartItemSelect;

/**
 * Places the order: checks the bag, coupon and total, reserves stock and (for
 * online payment) opens a gateway order. Stock and coupon uses are taken in
 * one transaction with conditional updates, so two shoppers can't both get
 * the last unit or the last coupon use.
 */
export async function placeOrder(
  userId: string,
  input: PlaceOrderInput,
  deps: { gateway?: Gateway | null; now?: Date } = {},
): Promise<PlaceOrderResult> {
  const now = deps.now ?? new Date();
  const gateway = input.paymentMethod === "PREPAID" ? ("gateway" in deps ? deps.gateway! : getGateway()) : null;
  if (input.paymentMethod === "PREPAID" && !gateway) {
    return { ok: false, error: "Online payment isn't available yet. Please choose cash on delivery." };
  }

  const [user, address, settings] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { email: true } }),
    getAddress(userId, input.addressId),
    getCheckoutSettings(),
  ]);
  if (!user) return { ok: false, error: "Please sign in again." };
  if (!address) return { ok: false, error: "Choose a delivery address." };

  // A new attempt replaces any earlier unpaid one, giving its stock back.
  const unpaid = await db.order.findMany({
    where: { userId, status: "PENDING_PAYMENT" },
    select: { id: true },
  });
  for (const order of unpaid) await releaseOrder(order.id, "CANCELLED", now);

  let order: { id: string; number: number; totalPaise: number };
  try {
    order = await db.$transaction(async (tx) => {
      const rows = await tx.cartItem.findMany({
        where: { cart: { userId } },
        orderBy: { createdAt: "asc" },
        select: checkoutLineSelect,
      });
      if (rows.length === 0) throw new CheckoutError("Your bag is empty.");
      const cart = summarizeCart(rows.map(toLineInput), settings);
      if (!cart.canCheckout) throw new CheckoutError(NEEDS_ATTENTION);

      const { outcome, couponId } = await applyCoupon(tx, input.couponCode, userId, cart.subtotalPaise, now);
      if (outcome && "error" in outcome) throw new CheckoutError(outcome.error);
      const totals = priceOrder({
        subtotalPaise: cart.subtotalPaise,
        discountPaise: discountOf(outcome),
        paymentMethod: input.paymentMethod,
        settings,
      });
      if (input.paymentMethod === "COD") {
        const cod = codAvailability(totals.totalPaise, settings);
        if (!cod.ok) throw new CheckoutError(cod.reason);
      }
      if (totals.totalPaise !== input.expectedTotalPaise) throw new CheckoutError(PRICE_CHANGED);

      for (const { quantity, variant } of rows) {
        if (!(await reserveStock(tx, variant.id, quantity))) {
          throw new CheckoutError(
            `Sorry, ${variant.product.name} (${variant.size}) just sold out. Please check your bag.`,
          );
        }
      }
      if (couponId && !(await claimCouponUse(tx, couponId))) {
        throw new CheckoutError("This coupon has been fully used.");
      }

      const cod = input.paymentMethod === "COD";
      const created = await tx.order.create({
        data: {
          userId,
          status: cod ? "COD_CONFIRMED" : "PENDING_PAYMENT",
          paymentMethod: input.paymentMethod,
          email: user.email,
          phone: address.phone,
          shippingAddress: {
            fullName: address.fullName,
            phone: address.phone,
            line1: address.line1,
            line2: address.line2,
            landmark: address.landmark,
            city: address.city,
            state: address.state,
            pincode: address.pincode,
          },
          ...totals,
          couponCode: outcome && "discountPaise" in outcome ? outcome.code : null,
          expiresAt: cod ? null : new Date(now.getTime() + PAYMENT_WINDOW_MS),
          placedAt: cod ? now : null,
          items: {
            create: rows.map(({ quantity, variant }, i) => {
              const line = cart.lines[i]!;
              return {
                variantId: variant.id,
                productId: variant.product.id,
                productName: variant.product.name,
                productSlug: variant.product.slug,
                size: variant.size,
                color: variant.color,
                sku: variant.sku,
                imageUrl: line.imageUrl,
                hsnCode: variant.product.hsnCode,
                gstRateBps: variant.product.gstRateBps,
                unitPricePaise: variant.pricePaise,
                mrpPaise: variant.mrpPaise,
                quantity,
                lineTotalPaise: line.lineTotalPaise,
              };
            }),
          },
        },
        select: { id: true, number: true, totalPaise: true },
      });

      await tx.stockMovement.createMany({
        data: rows.map(({ quantity, variant }) => ({
          variantId: variant.id,
          change: -quantity,
          reason: "ORDER_RESERVED" as const,
          orderId: created.id,
        })),
      });
      if (couponId) {
        await tx.couponUsage.create({ data: { couponId, userId, orderId: created.id } });
      }
      if (cod) await removeOrderedFromBag(tx, userId, created.id);
      return created;
    });
  } catch (error) {
    if (error instanceof CheckoutError) return { ok: false, error: error.message };
    throw error;
  }
  await expireOrderStock(order.id);

  if (!gateway) return { ok: true, orderId: order.id, orderNumber: order.number, payment: null };

  try {
    const gatewayOrder = await gateway.createOrder({
      amountPaise: order.totalPaise,
      receipt: `order #${order.number}`,
      notes: { orderId: order.id },
    });
    await db.payment.create({
      data: {
        orderId: order.id,
        provider: gateway.kind,
        razorpayOrderId: gatewayOrder.id,
        amountPaise: order.totalPaise,
      },
    });
    return {
      ok: true,
      orderId: order.id,
      orderNumber: order.number,
      payment: {
        kind: gateway.kind,
        keyId: gateway.keyId,
        gatewayOrderId: gatewayOrder.id,
        amountPaise: order.totalPaise,
      },
    };
  } catch (error) {
    console.error(`Could not open a payment for order ${order.id}`, error);
    await releaseOrder(order.id, "CANCELLED", now);
    return { ok: false, error: "We couldn't start the payment. Please try again." };
  }
}

/**
 * Takes `quantity` off the variant's stock only while at least that much is
 * left. The check and the change are one UPDATE, so concurrent checkouts can't
 * both take the last unit (Postgres re-checks the condition after a lock wait).
 */
export async function reserveStock(tx: Tx, variantId: string, quantity: number): Promise<boolean> {
  const { count } = await tx.productVariant.updateMany({
    where: { id: variantId, isActive: true, stock: { gte: quantity } },
    data: { stock: { decrement: quantity } },
  });
  return count === 1;
}

/** Counts one use of the coupon only while it is under its usage limit. */
export async function claimCouponUse(tx: Tx, couponId: string): Promise<boolean> {
  const { count } = await tx.coupon.updateMany({
    where: {
      id: couponId,
      OR: [{ usageLimit: null }, { usedCount: { lt: db.coupon.fields.usageLimit } }],
    },
    data: { usedCount: { increment: 1 } },
  });
  return count === 1;
}

/** Removes the ordered items from the shopper's bag. */
export async function removeOrderedFromBag(tx: Tx, userId: string, orderId: string): Promise<void> {
  const items = await tx.orderItem.findMany({ where: { orderId }, select: { variantId: true } });
  const variantIds = items.map((i) => i.variantId).filter((id): id is string => id !== null);
  await tx.cartItem.deleteMany({ where: { cart: { userId }, variantId: { in: variantIds } } });
}

/**
 * Ends an unpaid order (expired or replaced): gives its stock and coupon use
 * back. Only acts on PENDING_PAYMENT orders, so it is safe to call twice.
 */
export async function releaseOrder(
  orderId: string,
  status: "CANCELLED" | "EXPIRED",
  now = new Date(),
): Promise<boolean> {
  const released = await db.$transaction(async (tx) => {
    const { count } = await tx.order.updateMany({
      where: { id: orderId, status: "PENDING_PAYMENT" },
      data: { status, cancelledAt: now },
    });
    if (count === 0) return false;

    await restoreStockAndCoupon(tx, orderId);
    return true;
  });
  if (released) await expireOrderStock(orderId);
  return released;
}

/** Puts an order's items back in stock and gives its coupon use back. */
export async function restoreStockAndCoupon(tx: Prisma.TransactionClient, orderId: string): Promise<void> {
  const items = await tx.orderItem.findMany({
    where: { orderId, variantId: { not: null } },
    select: { variantId: true, quantity: true },
  });
  for (const item of items) {
    const { count: restored } = await tx.productVariant.updateMany({
      where: { id: item.variantId! },
      data: { stock: { increment: item.quantity } },
    });
    if (restored) {
      await tx.stockMovement.create({
        data: { variantId: item.variantId!, change: item.quantity, reason: "ORDER_RELEASED", orderId },
      });
    }
  }

  const usage = await tx.couponUsage.findUnique({ where: { orderId } });
  if (usage) {
    await tx.couponUsage.delete({ where: { id: usage.id } });
    await tx.coupon.update({ where: { id: usage.couponId }, data: { usedCount: { decrement: 1 } } });
  }
}
