import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { addItem, getCartSummary } from "@/server/cart";
import {
  claimCouponUse,
  getCheckoutQuote,
  placeOrder,
  releaseOrder,
  reserveStock,
} from "@/server/checkout";
import type { Gateway } from "@/server/payments/gateway";
import { createFixtures } from "./fixtures";

let fx: Awaited<ReturnType<typeof createFixtures>>;
const couponIds: string[] = [];

beforeAll(async () => {
  process.env.PAYMENT_GATEWAY = "fake";
  fx = await createFixtures();
});

afterAll(async () => {
  await fx.cleanup();
  await db.coupon.deleteMany({ where: { id: { in: couponIds } } });
  await db.$disconnect();
});

/** A shopper with an address and `quantity` of `variantId` in their bag. */
async function shopperWith(variantId: string, quantity: number) {
  const userId = await fx.createUser();
  const address = await fx.createAddressFor(userId);
  const added = await addItem({ userId }, variantId, quantity);
  if (!added.ok) throw new Error(added.error);
  return { userId, addressId: address.id };
}

async function setStock(variantId: string, stock: number) {
  await db.productVariant.update({ where: { id: variantId }, data: { stock } });
}

const stockOf = async (variantId: string) =>
  (await db.productVariant.findUniqueOrThrow({ where: { id: variantId } })).stock;

/** What the checkout page would show and send. */
async function quoteTotal(userId: string, paymentMethod: "PREPAID" | "COD", couponCode?: string) {
  return (await getCheckoutQuote(userId, { paymentMethod, couponCode })).totals.totalPaise;
}

async function createCoupon(data: { usageLimit?: number; perUserLimit?: number } = {}) {
  const coupon = await db.coupon.create({
    data: { code: `T${randomUUID().slice(0, 8).toUpperCase()}`, type: "PERCENT", value: 10, ...data },
  });
  couponIds.push(coupon.id);
  return coupon;
}

// The local database runs one connection, so the Promise.all tests below may
// run one after the other. These pin the guarded updates directly: they must
// refuse even when the caller's own check was passed with stale numbers.
describe("guarded updates", () => {
  it("never takes more stock than is left", async () => {
    await setStock(fx.large.id, 1);
    expect(await db.$transaction((tx) => reserveStock(tx, fx.large.id, 2))).toBe(false);
    expect(await stockOf(fx.large.id)).toBe(1);
    expect(await db.$transaction((tx) => reserveStock(tx, fx.large.id, 1))).toBe(true);
    expect(await stockOf(fx.large.id)).toBe(0);
  });

  it("never counts a coupon use past its limit", async () => {
    const coupon = await createCoupon({ usageLimit: 1 });
    expect(await db.$transaction((tx) => claimCouponUse(tx, coupon.id))).toBe(true);
    expect(await db.$transaction((tx) => claimCouponUse(tx, coupon.id))).toBe(false);
    expect((await db.coupon.findUniqueOrThrow({ where: { id: coupon.id } })).usedCount).toBe(1);
  });
});

describe("placeOrder", () => {
  it("reserves stock and opens a payment for a prepaid order", async () => {
    await setStock(fx.large.id, 50);
    const { userId, addressId } = await shopperWith(fx.large.id, 2);
    const expectedTotalPaise = await quoteTotal(userId, "PREPAID");
    // 2 × ₹599 = ₹1,198: free delivery.
    expect(expectedTotalPaise).toBe(119800);

    const result = await placeOrder(userId, { addressId, paymentMethod: "PREPAID", expectedTotalPaise });
    if (!result.ok) throw new Error(result.error);
    expect(result.payment?.gatewayOrderId).toMatch(/^order_fake_/);
    expect(result.payment?.amountPaise).toBe(119800);

    const order = await db.order.findUniqueOrThrow({
      where: { id: result.orderId },
      include: { items: true, payments: true },
    });
    expect(order.status).toBe("PENDING_PAYMENT");
    expect(order.number).toBeGreaterThan(10000);
    expect(order.expiresAt!.getTime() - order.createdAt.getTime()).toBeGreaterThanOrEqual(29 * 60_000);
    expect(order.items).toMatchObject([
      { sku: fx.large.sku, productName: fx.product.name, quantity: 2, unitPricePaise: 59900, lineTotalPaise: 119800 },
    ]);
    expect(order.payments).toMatchObject([{ status: "CREATED", amountPaise: 119800 }]);
    expect((order.shippingAddress as { pincode: string }).pincode).toBe("560001");
    expect(await stockOf(fx.large.id)).toBe(48);
    const movement = await db.stockMovement.findFirst({ where: { orderId: order.id } });
    expect(movement).toMatchObject({ change: -2, reason: "ORDER_RESERVED" });
    // The bag is emptied only once the payment succeeds.
    expect((await getCartSummary({ userId })).itemCount).toBe(2);
  });

  it("confirms a cash-on-delivery order at once and empties the bag", async () => {
    await setStock(fx.large.id, 50);
    const { userId, addressId } = await shopperWith(fx.large.id, 1);
    const expectedTotalPaise = await quoteTotal(userId, "COD");
    // ₹599 + ₹99 delivery.
    expect(expectedTotalPaise).toBe(69800);

    const result = await placeOrder(userId, { addressId, paymentMethod: "COD", expectedTotalPaise });
    if (!result.ok) throw new Error(result.error);
    expect(result.payment).toBeNull();
    const order = await db.order.findUniqueOrThrow({ where: { id: result.orderId } });
    expect(order).toMatchObject({ status: "COD_CONFIRMED", paymentMethod: "COD", shippingPaise: 9900 });
    expect(order.placedAt).not.toBeNull();
    expect((await getCartSummary({ userId })).itemCount).toBe(0);
  });

  it("refuses when the bag has a problem line", async () => {
    await setStock(fx.medium.id, 3);
    const { userId, addressId } = await shopperWith(fx.medium.id, 3);
    await setStock(fx.medium.id, 1);
    const result = await placeOrder(userId, {
      addressId,
      paymentMethod: "COD",
      expectedTotalPaise: 999999,
    });
    expect(result).toEqual({ ok: false, error: "Some items in your bag need your attention." });
  });

  it("refuses when the total changed since the shopper saw it", async () => {
    await setStock(fx.large.id, 50);
    const { userId, addressId } = await shopperWith(fx.large.id, 1);
    const result = await placeOrder(userId, {
      addressId,
      paymentMethod: "PREPAID",
      expectedTotalPaise: 1,
    });
    expect(result).toEqual({ ok: false, error: "Prices have changed. Please check your order again." });
    expect(await stockOf(fx.large.id)).toBe(50);
  });

  it("refuses another shopper's address", async () => {
    const { userId } = await shopperWith(fx.large.id, 1);
    const stranger = await fx.createUser();
    const strangerAddress = await fx.createAddressFor(stranger);
    const result = await placeOrder(userId, {
      addressId: strangerAddress.id,
      paymentMethod: "COD",
      expectedTotalPaise: await quoteTotal(userId, "COD"),
    });
    expect(result).toEqual({ ok: false, error: "Choose a delivery address." });
  });

  it("cancels the shopper's earlier unpaid order and gives its stock back", async () => {
    await setStock(fx.large.id, 50);
    const { userId, addressId } = await shopperWith(fx.large.id, 1);
    const expectedTotalPaise = await quoteTotal(userId, "PREPAID");
    const first = await placeOrder(userId, { addressId, paymentMethod: "PREPAID", expectedTotalPaise });
    const second = await placeOrder(userId, { addressId, paymentMethod: "PREPAID", expectedTotalPaise });
    if (!first.ok || !second.ok) throw new Error("placement failed");
    expect((await db.order.findUniqueOrThrow({ where: { id: first.orderId } })).status).toBe("CANCELLED");
    expect(await stockOf(fx.large.id)).toBe(49);
  });

  it("reserves the last unit only once", async () => {
    await setStock(fx.large.id, 1);
    const a = await shopperWith(fx.large.id, 1);
    const b = await shopperWith(fx.large.id, 1);
    const total = await quoteTotal(a.userId, "COD");
    const results = await Promise.all([
      placeOrder(a.userId, { addressId: a.addressId, paymentMethod: "COD", expectedTotalPaise: total }),
      placeOrder(b.userId, { addressId: b.addressId, paymentMethod: "COD", expectedTotalPaise: total }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({ ok: false });
    expect(await stockOf(fx.large.id)).toBe(0);
  });

  it("applies a coupon and records its use", async () => {
    await setStock(fx.large.id, 50);
    const coupon = await createCoupon();
    const { userId, addressId } = await shopperWith(fx.large.id, 2);
    const quote = await getCheckoutQuote(userId, { paymentMethod: "PREPAID", couponCode: coupon.code.toLowerCase() });
    expect(quote.coupon).toEqual({ code: coupon.code, discountPaise: 11980 });

    const result = await placeOrder(userId, {
      addressId,
      paymentMethod: "PREPAID",
      couponCode: coupon.code,
      expectedTotalPaise: quote.totals.totalPaise,
    });
    if (!result.ok) throw new Error(result.error);
    const order = await db.order.findUniqueOrThrow({ where: { id: result.orderId }, include: { couponUsage: true } });
    expect(order).toMatchObject({ couponCode: coupon.code, discountPaise: 11980 });
    expect(order.couponUsage?.couponId).toBe(coupon.id);
    expect((await db.coupon.findUniqueOrThrow({ where: { id: coupon.id } })).usedCount).toBe(1);

    // Releasing the unpaid order gives the coupon use back.
    expect(await releaseOrder(result.orderId, "EXPIRED")).toBe(true);
    expect((await db.coupon.findUniqueOrThrow({ where: { id: coupon.id } })).usedCount).toBe(0);
    expect(await db.couponUsage.count({ where: { orderId: result.orderId } })).toBe(0);
  });

  it("lets only one order use a coupon's last use", async () => {
    await setStock(fx.large.id, 50);
    const coupon = await createCoupon({ usageLimit: 1 });
    const a = await shopperWith(fx.large.id, 1);
    const b = await shopperWith(fx.large.id, 1);
    const total = (await getCheckoutQuote(a.userId, { paymentMethod: "COD", couponCode: coupon.code })).totals
      .totalPaise;
    const results = await Promise.all(
      [a, b].map((s) =>
        placeOrder(s.userId, {
          addressId: s.addressId,
          paymentMethod: "COD",
          couponCode: coupon.code,
          expectedTotalPaise: total,
        }),
      ),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toEqual({ ok: false, error: "This coupon has been fully used." });
    expect((await db.coupon.findUniqueOrThrow({ where: { id: coupon.id } })).usedCount).toBe(1);
  });

  it("releases the order when the payment gateway fails", async () => {
    await setStock(fx.large.id, 50);
    const { userId, addressId } = await shopperWith(fx.large.id, 1);
    const broken: Gateway = {
      kind: "razorpay",
      keyId: "rzp_test",
      secret: "s",
      refund: async () => {
        throw new Error("not used");
      },
      createOrder: async () => {
        throw new Error("Razorpay is down");
      },
    };
    const result = await placeOrder(
      userId,
      { addressId, paymentMethod: "PREPAID", expectedTotalPaise: await quoteTotal(userId, "PREPAID") },
      { gateway: broken },
    );
    expect(result).toEqual({ ok: false, error: "We couldn't start the payment. Please try again." });
    expect(await stockOf(fx.large.id)).toBe(50);
    const order = await db.order.findFirstOrThrow({ where: { userId } });
    expect(order.status).toBe("CANCELLED");
  });

  it("refuses online payment when no gateway is set up", async () => {
    const { userId, addressId } = await shopperWith(fx.large.id, 1);
    const result = await placeOrder(
      userId,
      { addressId, paymentMethod: "PREPAID", expectedTotalPaise: await quoteTotal(userId, "PREPAID") },
      { gateway: null },
    );
    expect(result).toEqual({
      ok: false,
      error: "Online payment isn't available yet. Please choose cash on delivery.",
    });
  });
});
