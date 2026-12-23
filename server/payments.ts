import "server-only";
import { applyRefundEvent } from "@/server/refunds";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { verifyPaymentSignature, verifyWebhookSignature } from "@/lib/payments/signature";
import { removeOrderedFromBag, reserveStock } from "@/server/checkout";
import { expireOrderStock } from "@/server/stock-cache";
import { getGateway } from "@/server/payments/gateway";

// Payment results reach us twice: from the browser (Razorpay Checkout's
// success handler) and from Razorpay's webhook. Both go through markOrderPaid,
// which changes an order to PAID exactly once.

export type ConfirmResult =
  | { ok: true; orderId: string; newlyPaid: boolean }
  | { ok: false; error: string };

type PaidOutcome =
  | { outcome: "paid"; orderId: string }
  | { outcome: "already" | "refund_needed" | "amount_mismatch"; orderId: string }
  | { outcome: "unknown" };

const CONFIRM_FAILED =
  "We couldn't confirm this payment. If money was taken, your order will update once the payment reaches us.";
const REFUND_NEEDED = "Paid after the order expired and the stock was gone. Refund needed.";

/** Rolls back a late-capture attempt. */
class LateCaptureError extends Error {}

/**
 * Records a successful payment for the gateway order and moves its order to
 * PAID. Only the call that makes the change gets "paid" (so emails go once).
 */
export async function markOrderPaid(
  gatewayOrderId: string,
  info: { paymentId: string; method?: string | null; amountPaise?: number },
  now = new Date(),
): Promise<PaidOutcome> {
  const payment = await db.payment.findUnique({
    where: { razorpayOrderId: gatewayOrderId },
    select: { id: true, amountPaise: true, orderId: true, order: { select: { userId: true, couponCode: true } } },
  });
  if (!payment) return { outcome: "unknown" };
  const { orderId } = payment;
  if (info.amountPaise !== undefined && info.amountPaise !== payment.amountPaise) {
    console.error(
      `Payment ${info.paymentId} for order ${orderId} is ${info.amountPaise} paise, expected ${payment.amountPaise}`,
    );
    return { outcome: "amount_mismatch", orderId };
  }

  await db.payment.updateMany({
    where: { id: payment.id, status: { not: "CAPTURED" } },
    data: {
      status: "CAPTURED",
      razorpayPaymentId: info.paymentId,
      method: info.method ?? null,
      errorCode: null,
      errorDescription: null,
    },
  });

  const paidNow = await db.$transaction(async (tx) => {
    const { count } = await tx.order.updateMany({
      where: { id: orderId, status: "PENDING_PAYMENT" },
      data: { status: "PAID", placedAt: now, expiresAt: null },
    });
    if (count === 1) await removeOrderedFromBag(tx, payment.order.userId, orderId);
    return count === 1;
  });
  if (paidNow) return { outcome: "paid", orderId };

  const { status } = await db.order.findUniqueOrThrow({ where: { id: orderId }, select: { status: true } });
  if (status !== "EXPIRED" && status !== "CANCELLED") return { outcome: "already", orderId };

  // The order was released before the money arrived: take the stock again.
  try {
    await db.$transaction(async (tx) => {
      const { count } = await tx.order.updateMany({
        where: { id: orderId, status: { in: ["EXPIRED", "CANCELLED"] } },
        data: { status: "PAID", placedAt: now, expiresAt: null, cancelledAt: null },
      });
      if (count === 0) throw new LateCaptureError("raced");
      const items = await tx.orderItem.findMany({
        where: { orderId },
        select: { variantId: true, quantity: true },
      });
      for (const item of items) {
        if (!item.variantId || !(await reserveStock(tx, item.variantId, item.quantity))) {
          throw new LateCaptureError("stock");
        }
      }
      await tx.stockMovement.createMany({
        data: items.map((item) => ({
          variantId: item.variantId!,
          change: -item.quantity,
          reason: "ORDER_RESERVED" as const,
          orderId,
        })),
      });
      const coupon = payment.order.couponCode
        ? await tx.coupon.findUnique({ where: { code: payment.order.couponCode }, select: { id: true } })
        : null;
      if (coupon) {
        await tx.coupon.update({ where: { id: coupon.id }, data: { usedCount: { increment: 1 } } });
        await tx.couponUsage.create({ data: { couponId: coupon.id, userId: payment.order.userId, orderId } });
      }
      await removeOrderedFromBag(tx, payment.order.userId, orderId);
    });
    await expireOrderStock(orderId);
    return { outcome: "paid", orderId };
  } catch (error) {
    if (!(error instanceof LateCaptureError)) throw error;
    if (error.message === "raced") return { outcome: "already", orderId };
    await db.payment.update({ where: { id: payment.id }, data: { errorDescription: REFUND_NEEDED } });
    console.error(`Order ${orderId}: ${REFUND_NEEDED}`);
    return { outcome: "refund_needed", orderId };
  }
}

/** A failed attempt. The order stays payable (the shopper can try again). */
export async function recordPaymentFailure(
  gatewayOrderId: string,
  failure: { code: string | null; description: string | null },
): Promise<void> {
  await db.payment.updateMany({
    where: { razorpayOrderId: gatewayOrderId, status: { not: "CAPTURED" } },
    data: {
      status: "FAILED",
      errorCode: failure.code?.slice(0, 100) ?? null,
      errorDescription: failure.description?.slice(0, 500) ?? null,
    },
  });
}

const isToken = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 200;

/** Razorpay Checkout's success result, sent on by the shopper's browser. */
export async function confirmCheckoutPayment(
  userId: string,
  result: { gatewayOrderId: unknown; paymentId: unknown; signature: unknown },
): Promise<ConfirmResult> {
  const { gatewayOrderId, paymentId, signature } = result;
  const gateway = getGateway();
  if (!gateway || !isToken(gatewayOrderId) || !isToken(paymentId) || !isToken(signature)) {
    return { ok: false, error: CONFIRM_FAILED };
  }
  if (!verifyPaymentSignature({ orderId: gatewayOrderId, paymentId, signature }, gateway.secret)) {
    return { ok: false, error: CONFIRM_FAILED };
  }
  const payment = await db.payment.findUnique({
    where: { razorpayOrderId: gatewayOrderId },
    select: { order: { select: { id: true, userId: true } } },
  });
  if (!payment || payment.order.userId !== userId) return { ok: false, error: CONFIRM_FAILED };

  const paid = await markOrderPaid(gatewayOrderId, { paymentId });
  return { ok: true, orderId: payment.order.id, newlyPaid: paid.outcome === "paid" };
}

type RazorpayPaymentEntity = {
  id?: string;
  order_id?: string;
  amount?: number;
  method?: string;
  error_code?: string | null;
  error_description?: string | null;
};

export type WebhookResult = { status: number; newlyPaidOrderId?: string };

/**
 * Razorpay webhook: verifies the signature over the raw body, ignores events
 * already processed, and applies payment.captured / order.paid / payment.failed.
 */
export async function handleRazorpayWebhook(
  rawBody: string,
  headers: { signature: string | null; eventId: string | null },
): Promise<WebhookResult> {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    console.error("RAZORPAY_WEBHOOK_SECRET is not set; webhook refused");
    return { status: 503 };
  }
  if (!headers.signature || !verifyWebhookSignature(rawBody, headers.signature, secret)) {
    return { status: 400 };
  }
  let event: {
    event?: string;
    payload?: {
      payment?: { entity?: RazorpayPaymentEntity };
      refund?: { entity?: { id?: string; status?: string } };
    };
  };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return { status: 400 };
  }

  const key = {
    provider: "razorpay",
    eventId: headers.eventId || createHash("sha256").update(rawBody).digest("hex"),
  };
  const { count } = await db.webhookEvent.createMany({
    data: [{ ...key, eventType: event.event ?? null, payload: event as object }],
    skipDuplicates: true,
  });
  if (count === 0) {
    const seen = await db.webhookEvent.findUnique({ where: { provider_eventId: key } });
    if (seen?.processedAt) return { status: 200 };
  }

  let newlyPaidOrderId: string | undefined;
  const payment = event.payload?.payment?.entity;
  if (payment?.order_id && payment.id) {
    if (event.event === "payment.captured" || event.event === "order.paid") {
      const paid = await markOrderPaid(payment.order_id, {
        paymentId: payment.id,
        method: payment.method ?? null,
        amountPaise: payment.amount,
      });
      if (paid.outcome === "paid") newlyPaidOrderId = paid.orderId;
    } else if (event.event === "payment.failed") {
      await recordPaymentFailure(payment.order_id, {
        code: payment.error_code ?? null,
        description: payment.error_description ?? null,
      });
    }
  }

  const refund = event.payload?.refund?.entity;
  if (refund?.id && (event.event === "refund.processed" || event.event === "refund.failed")) {
    await applyRefundEvent(refund.id, event.event === "refund.processed" ? "processed" : "failed");
  }

  await db.webhookEvent.update({ where: { provider_eventId: key }, data: { processedAt: new Date() } });
  return newlyPaidOrderId ? { status: 200, newlyPaidOrderId } : { status: 200 };
}
