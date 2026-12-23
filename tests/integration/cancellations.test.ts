import { createHmac, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { cancelOrder } from "@/server/cancellations";
import { shipOrder } from "@/server/fulfilment";
import { handleRazorpayWebhook } from "@/server/payments";
import { getGateway, type Gateway } from "@/server/payments/gateway";
import { recordManualRefund, retryRefund, startRefund } from "@/server/refunds";
import { getShippingProvider } from "@/server/shipping/provider";
import { createFixtures } from "./fixtures";

let fx: Awaited<ReturnType<typeof createFixtures>>;
let gateway: Gateway;
const couponIds: string[] = [];

beforeAll(async () => {
  process.env.PAYMENT_GATEWAY = "fake";
  process.env.SHIPPING_PROVIDER = "fake";
  process.env.RAZORPAY_WEBHOOK_SECRET = "test-webhook-secret";
  gateway = getGateway()!;
  fx = await createFixtures();
});

afterAll(async () => {
  await fx.cleanup();
  await db.coupon.deleteMany({ where: { id: { in: couponIds } } });
  await db.$disconnect();
});

const stockOf = async (id: string) => (await db.productVariant.findUniqueOrThrow({ where: { id } })).stock;
const orderOf = (id: string) =>
  db.order.findUniqueOrThrow({ where: { id }, include: { payments: true, refunds: true } });
const failingGateway = (): Gateway => ({
  ...gateway,
  refund: async () => {
    throw new Error("Razorpay is down");
  },
});

describe("cancelling an order", () => {
  it("cancels a COD order and puts the stock back", async () => {
    const before = await stockOf(fx.large.id);
    const { userId, orderId } = await fx.placedOrder({ quantity: 2 });
    expect(await stockOf(fx.large.id)).toBe(before - 2);
    expect(await cancelOrder(orderId, { userId }, { gateway })).toEqual({ ok: true, refund: null });
    const order = await orderOf(orderId);
    expect(order.status).toBe("CANCELLED");
    expect(order.cancelledAt).not.toBeNull();
    expect(await stockOf(fx.large.id)).toBe(before);
  });

  it("refunds a paid order in full", async () => {
    const { userId, orderId, totalPaise } = await fx.placedOrder({ method: "PREPAID" });
    const result = await cancelOrder(orderId, { userId }, { gateway });
    expect(result).toEqual({ ok: true, refund: { status: "PROCESSED", amountPaise: totalPaise } });
    const order = await orderOf(orderId);
    expect(order.refunds[0]).toMatchObject({ amountPaise: totalPaise, status: "PROCESSED" });
    expect(order.refunds[0].razorpayRefundId).toMatch(/^rfnd_fake_/);
    expect(order.payments[0].status).toBe("REFUNDED");
  });

  it("gives the coupon use back", async () => {
    const coupon = await db.coupon.create({
      data: { code: `C${randomUUID().slice(0, 8).toUpperCase()}`, type: "PERCENT", value: 10 },
    });
    couponIds.push(coupon.id);
    const { userId, orderId } = await fx.placedOrder({ couponCode: coupon.code });
    expect((await db.coupon.findUniqueOrThrow({ where: { id: coupon.id } })).usedCount).toBe(1);
    await cancelOrder(orderId, { userId }, { gateway });
    expect((await db.coupon.findUniqueOrThrow({ where: { id: coupon.id } })).usedCount).toBe(0);
  });

  it("refuses someone else's order", async () => {
    const { orderId } = await fx.placedOrder();
    const stranger = await fx.createUser();
    expect(await cancelOrder(orderId, { userId: stranger }, { gateway })).toEqual({ ok: false, error: "Order not found." });
  });

  it("refuses once the order has shipped", async () => {
    const { userId, orderId } = await fx.placedOrder();
    await shipOrder(orderId, { provider: getShippingProvider() });
    const result = await cancelOrder(orderId, { userId }, { gateway });
    expect(result.ok).toBe(false);
    expect((await orderOf(orderId)).status).toBe("SHIPPED");
  });

  it("only cancels once", async () => {
    const { orderId, userId } = await fx.placedOrder({ method: "PREPAID" });
    await cancelOrder(orderId, { admin: true }, { gateway });
    expect((await cancelOrder(orderId, { userId }, { gateway })).ok).toBe(false);
    expect((await orderOf(orderId)).refunds).toHaveLength(1);
  });
});

describe("refunds", () => {
  it("keeps a refund that failed to start, and retries it", async () => {
    const { userId, orderId } = await fx.placedOrder({ method: "PREPAID" });
    const result = await cancelOrder(orderId, { userId }, { gateway: failingGateway() });
    expect(result).toMatchObject({ ok: true, refund: { status: "PENDING" } });
    const [refund] = (await orderOf(orderId)).refunds;
    expect(refund.razorpayRefundId).toBeNull();
    expect(await retryRefund(refund.id, gateway)).toEqual({ ok: true, status: "PROCESSED" });
    expect(await retryRefund(refund.id, gateway)).toEqual({ ok: false, error: "This refund has already started." });
  });

  it("won't refund more than was paid", async () => {
    const { orderId, totalPaise } = await fx.placedOrder({ method: "PREPAID" });
    const paymentId = (await orderOf(orderId)).payments[0].id;
    expect((await startRefund({ orderId, paymentId, amountPaise: totalPaise - 100, reason: "part" }, gateway)).ok).toBe(true);
    expect(await startRefund({ orderId, paymentId, amountPaise: 101, reason: "too much" }, gateway)).toEqual({
      ok: false,
      error: "That's more than is left to refund (₹1).",
    });
    expect((await orderOf(orderId)).payments[0].status).toBe("PARTIALLY_REFUNDED");
  });

  it("records a manual refund for cash on delivery", async () => {
    const { orderId } = await fx.placedOrder();
    const refund = await recordManualRefund({ orderId, amountPaise: 5000, reference: "UPI 4021", reason: "return" });
    expect(refund).toMatchObject({ status: "PROCESSED", manualReference: "UPI 4021", paymentId: null });
  });

  it("updates a pending refund from Razorpay's webhook", async () => {
    const { userId, orderId } = await fx.placedOrder({ method: "PREPAID" });
    const pending: Gateway = { ...gateway, refund: async () => ({ id: `rfnd_${randomUUID().slice(0, 12)}`, status: "pending" }) };
    await cancelOrder(orderId, { userId }, { gateway: pending });
    const [refund] = (await orderOf(orderId)).refunds;
    expect(refund.status).toBe("PENDING");

    const body = JSON.stringify({
      event: "refund.processed",
      payload: { refund: { entity: { id: refund.razorpayRefundId, amount: refund.amountPaise, status: "processed" } } },
    });
    const signature = createHmac("sha256", "test-webhook-secret").update(body).digest("hex");
    expect((await handleRazorpayWebhook(body, { signature, eventId: randomUUID() })).status).toBe(200);
    const order = await orderOf(orderId);
    expect(order.refunds[0].status).toBe("PROCESSED");
    expect(order.payments[0].status).toBe("REFUNDED");
  });
});
