import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { hmacSha256Hex } from "@/lib/payments/signature";
import { addItem, getCartSummary } from "@/server/cart";
import { getCheckoutQuote, placeOrder, releaseOrder } from "@/server/checkout";
import { getGateway } from "@/server/payments/gateway";
import { confirmCheckoutPayment, handleRazorpayWebhook } from "@/server/payments";
import { createFixtures } from "./fixtures";

const WEBHOOK_SECRET = "test-webhook-secret";
let fx: Awaited<ReturnType<typeof createFixtures>>;

beforeAll(async () => {
  process.env.PAYMENT_GATEWAY = "fake";
  process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;
  fx = await createFixtures();
});

afterAll(async () => {
  await fx.cleanup();
  await db.$disconnect();
});

const stockOf = async (variantId: string) =>
  (await db.productVariant.findUniqueOrThrow({ where: { id: variantId } })).stock;

/** A placed, unpaid online order for a new shopper. */
async function unpaidOrder(quantity = 1) {
  const userId = await fx.createUser();
  const address = await fx.createAddressFor(userId);
  const added = await addItem({ userId }, fx.large.id, quantity);
  if (!added.ok) throw new Error(added.error);
  const quote = await getCheckoutQuote(userId, { paymentMethod: "PREPAID" });
  const placed = await placeOrder(userId, {
    addressId: address.id,
    paymentMethod: "PREPAID",
    expectedTotalPaise: quote.totals.totalPaise,
  });
  if (!placed.ok || !placed.payment) throw new Error("placement failed");
  return { userId, orderId: placed.orderId, gatewayOrderId: placed.payment.gatewayOrderId, amountPaise: placed.payment.amountPaise };
}

/** What Razorpay Checkout hands the browser after a successful payment. */
function checkoutSuccess(gatewayOrderId: string) {
  const paymentId = `pay_${randomUUID().slice(0, 12)}`;
  const signature = hmacSha256Hex(getGateway()!.secret, `${gatewayOrderId}|${paymentId}`);
  return { gatewayOrderId, paymentId, signature };
}

function webhook(event: string, entity: Record<string, unknown>, eventId = randomUUID()) {
  const rawBody = JSON.stringify({
    entity: "event",
    event,
    payload: { payment: { entity: { entity: "payment", currency: "INR", ...entity } } },
  });
  return {
    rawBody,
    headers: { signature: hmacSha256Hex(WEBHOOK_SECRET, rawBody), eventId },
  };
}

const orderOf = (id: string) =>
  db.order.findUniqueOrThrow({ where: { id }, include: { payments: true } });

describe("confirmCheckoutPayment", () => {
  it("marks the order paid and empties the bag", async () => {
    const o = await unpaidOrder(2);
    const result = await confirmCheckoutPayment(o.userId, checkoutSuccess(o.gatewayOrderId));
    expect(result).toEqual({ ok: true, orderId: o.orderId, newlyPaid: true });

    const order = await orderOf(o.orderId);
    expect(order.status).toBe("PAID");
    expect(order.placedAt).not.toBeNull();
    expect(order.expiresAt).toBeNull();
    expect(order.payments[0]).toMatchObject({ status: "CAPTURED" });
    expect((await getCartSummary({ userId: o.userId })).itemCount).toBe(0);
  });

  it("is idempotent", async () => {
    const o = await unpaidOrder();
    const success = checkoutSuccess(o.gatewayOrderId);
    await confirmCheckoutPayment(o.userId, success);
    expect(await confirmCheckoutPayment(o.userId, success)).toEqual({
      ok: true,
      orderId: o.orderId,
      newlyPaid: false,
    });
  });

  it("refuses a bad signature", async () => {
    const o = await unpaidOrder();
    const result = await confirmCheckoutPayment(o.userId, {
      ...checkoutSuccess(o.gatewayOrderId),
      signature: "0".repeat(64),
    });
    expect(result).toEqual({
      ok: false,
      error: "We couldn't confirm this payment. If money was taken, your order will update once the payment reaches us.",
    });
    expect((await orderOf(o.orderId)).status).toBe("PENDING_PAYMENT");
  });

  it("refuses to confirm another shopper's order", async () => {
    const o = await unpaidOrder();
    const stranger = await fx.createUser();
    const result = await confirmCheckoutPayment(stranger, checkoutSuccess(o.gatewayOrderId));
    expect(result.ok).toBe(false);
    expect((await orderOf(o.orderId)).status).toBe("PENDING_PAYMENT");
  });
});

describe("handleRazorpayWebhook", () => {
  it("marks the order paid on payment.captured", async () => {
    const o = await unpaidOrder();
    const hook = webhook("payment.captured", {
      id: "pay_hook1",
      order_id: o.gatewayOrderId,
      amount: o.amountPaise,
      method: "upi",
      status: "captured",
    });
    expect(await handleRazorpayWebhook(hook.rawBody, hook.headers)).toEqual({
      status: 200,
      newlyPaidOrderId: o.orderId,
    });
    const order = await orderOf(o.orderId);
    expect(order.status).toBe("PAID");
    expect(order.payments[0]).toMatchObject({ status: "CAPTURED", method: "upi", razorpayPaymentId: "pay_hook1" });
  });

  it("ignores a repeated delivery of the same event", async () => {
    const o = await unpaidOrder();
    const hook = webhook("payment.captured", {
      id: "pay_hook2",
      order_id: o.gatewayOrderId,
      amount: o.amountPaise,
    });
    await handleRazorpayWebhook(hook.rawBody, hook.headers);
    expect(await handleRazorpayWebhook(hook.rawBody, hook.headers)).toEqual({ status: 200 });
    expect(await db.webhookEvent.count({ where: { eventId: hook.headers.eventId } })).toBe(1);
  });

  it("rejects a bad signature", async () => {
    const o = await unpaidOrder();
    const hook = webhook("payment.captured", { id: "pay_x", order_id: o.gatewayOrderId, amount: o.amountPaise });
    expect(
      await handleRazorpayWebhook(hook.rawBody, { ...hook.headers, signature: hmacSha256Hex("wrong", hook.rawBody) }),
    ).toEqual({ status: 400 });
    expect((await orderOf(o.orderId)).status).toBe("PENDING_PAYMENT");
  });

  it("does not mark paid when the amount doesn't match", async () => {
    const o = await unpaidOrder();
    const hook = webhook("payment.captured", { id: "pay_short", order_id: o.gatewayOrderId, amount: 100 });
    expect((await handleRazorpayWebhook(hook.rawBody, hook.headers)).status).toBe(200);
    expect((await orderOf(o.orderId)).status).toBe("PENDING_PAYMENT");
  });

  it("records a failed attempt and keeps the order payable", async () => {
    const o = await unpaidOrder();
    const hook = webhook("payment.failed", {
      id: "pay_fail",
      order_id: o.gatewayOrderId,
      amount: o.amountPaise,
      error_code: "BAD_REQUEST_ERROR",
      error_description: "Payment was cancelled by the customer",
    });
    await handleRazorpayWebhook(hook.rawBody, hook.headers);
    const order = await orderOf(o.orderId);
    expect(order.status).toBe("PENDING_PAYMENT");
    expect(order.payments[0]).toMatchObject({
      status: "FAILED",
      errorCode: "BAD_REQUEST_ERROR",
      errorDescription: "Payment was cancelled by the customer",
    });
  });

  it("takes a payment that arrives after expiry when the stock is still there", async () => {
    await db.productVariant.update({ where: { id: fx.large.id }, data: { stock: 50 } });
    const o = await unpaidOrder(2);
    await releaseOrder(o.orderId, "EXPIRED");
    expect(await stockOf(fx.large.id)).toBe(50);

    const hook = webhook("payment.captured", { id: "pay_late", order_id: o.gatewayOrderId, amount: o.amountPaise });
    expect((await handleRazorpayWebhook(hook.rawBody, hook.headers)).newlyPaidOrderId).toBe(o.orderId);
    expect((await orderOf(o.orderId)).status).toBe("PAID");
    expect(await stockOf(fx.large.id)).toBe(48);
  });

  it("flags a late payment for refund when the stock is gone", async () => {
    await db.productVariant.update({ where: { id: fx.large.id }, data: { stock: 50 } });
    const o = await unpaidOrder(1);
    await releaseOrder(o.orderId, "EXPIRED");
    await db.productVariant.update({ where: { id: fx.large.id }, data: { stock: 0 } });

    const hook = webhook("payment.captured", { id: "pay_late2", order_id: o.gatewayOrderId, amount: o.amountPaise });
    expect(await handleRazorpayWebhook(hook.rawBody, hook.headers)).toEqual({ status: 200 });
    const order = await orderOf(o.orderId);
    expect(order.status).toBe("EXPIRED");
    expect(order.payments[0]).toMatchObject({
      status: "CAPTURED",
      errorDescription: "Paid after the order expired and the stock was gone. Refund needed.",
    });
    expect(await stockOf(fx.large.id)).toBe(0);
    await db.productVariant.update({ where: { id: fx.large.id }, data: { stock: 50 } });
  });
});
