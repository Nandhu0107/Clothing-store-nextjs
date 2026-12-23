import "server-only";
import type { RefundStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";
import type { Gateway } from "@/server/payments/gateway";

// Refund rows are written before Razorpay is called, so a refund that fails
// to start is never lost: it stays PENDING without a Razorpay id and the admin
// can retry it.

const STATUS: Record<"processed" | "pending" | "failed", RefundStatus> = {
  processed: "PROCESSED",
  pending: "PENDING",
  failed: "FAILED",
};

/** Sets the payment to REFUNDED / PARTIALLY_REFUNDED from its processed refunds. */
async function syncPaymentStatus(paymentId: string) {
  const payment = await db.payment.findUnique({
    where: { id: paymentId },
    include: { refunds: { where: { status: "PROCESSED" }, select: { amountPaise: true } } },
  });
  if (!payment || (payment.status !== "CAPTURED" && payment.status !== "PARTIALLY_REFUNDED")) return;
  const refunded = payment.refunds.reduce((sum, r) => sum + r.amountPaise, 0);
  if (refunded === 0) return;
  await db.payment.update({
    where: { id: paymentId },
    data: { status: refunded >= payment.amountPaise ? "REFUNDED" : "PARTIALLY_REFUNDED" },
  });
}

async function sendToGateway(refundId: string, gateway: Gateway | null): Promise<RefundStatus> {
  const refund = await db.refund.findUniqueOrThrow({ where: { id: refundId }, include: { payment: true } });
  if (!gateway || !refund.payment?.razorpayPaymentId) return "PENDING";
  try {
    const result = await gateway.refund({
      paymentId: refund.payment.razorpayPaymentId,
      amountPaise: refund.amountPaise,
      receipt: refund.id,
      notes: { reason: (refund.reason ?? "").slice(0, 250) },
    });
    const status = STATUS[result.status];
    await db.refund.update({ where: { id: refund.id }, data: { razorpayRefundId: result.id, status } });
    await syncPaymentStatus(refund.payment.id);
    return status;
  } catch (error) {
    console.error(`Refund ${refund.id} didn't start; retry it from the admin order page`, error);
    return "PENDING";
  }
}

export async function startRefund(
  input: { orderId: string; paymentId: string; amountPaise: number; reason: string; returnRequestId?: string },
  gateway: Gateway | null,
): Promise<{ ok: true; refundId: string; status: RefundStatus } | { ok: false; error: string }> {
  const payment = await db.payment.findUnique({
    where: { id: input.paymentId },
    include: { refunds: { where: { status: { not: "FAILED" } }, select: { amountPaise: true } } },
  });
  if (!payment || payment.orderId !== input.orderId || !["CAPTURED", "PARTIALLY_REFUNDED"].includes(payment.status)) {
    return { ok: false, error: "There's no payment to refund." };
  }
  const left = payment.amountPaise - payment.refunds.reduce((sum, r) => sum + r.amountPaise, 0);
  if (input.amountPaise <= 0 || input.amountPaise > left) {
    return { ok: false, error: `That's more than is left to refund (${formatINR(Math.max(left, 0))}).` };
  }
  const refund = await db.refund.create({
    data: {
      orderId: input.orderId,
      paymentId: payment.id,
      amountPaise: input.amountPaise,
      reason: input.reason,
      returnRequestId: input.returnRequestId ?? null,
    },
  });
  return { ok: true, refundId: refund.id, status: await sendToGateway(refund.id, gateway) };
}

export async function retryRefund(
  refundId: string,
  gateway: Gateway | null,
): Promise<{ ok: true; status: RefundStatus } | { ok: false; error: string }> {
  const refund = await db.refund.findUnique({ where: { id: refundId } });
  if (!refund || refund.status !== "PENDING" || refund.razorpayRefundId || !refund.paymentId) {
    return { ok: false, error: "This refund has already started." };
  }
  if (!gateway) return { ok: false, error: "Online payments aren't set up, so the refund can't be sent." };
  const status = await sendToGateway(refund.id, gateway);
  return status === "PENDING" && !(await db.refund.findUniqueOrThrow({ where: { id: refundId } })).razorpayRefundId
    ? { ok: false, error: "Razorpay didn't accept the refund. Try again later." }
    : { ok: true, status };
}

/** A refund paid outside Razorpay (cash-on-delivery orders), recorded by the admin. */
export async function recordManualRefund(input: {
  orderId: string;
  amountPaise: number;
  reference: string;
  reason: string;
  returnRequestId?: string;
}) {
  return db.refund.create({
    data: {
      orderId: input.orderId,
      amountPaise: input.amountPaise,
      reason: input.reason,
      manualReference: input.reference,
      status: "PROCESSED",
      returnRequestId: input.returnRequestId ?? null,
    },
  });
}

/** Razorpay webhook refund.processed / refund.failed. */
export async function applyRefundEvent(razorpayRefundId: string, status: "processed" | "failed") {
  const refund = await db.refund.findUnique({ where: { razorpayRefundId } });
  if (!refund) return false;
  await db.refund.updateMany({
    where: { id: refund.id, status: "PENDING" },
    data: { status: STATUS[status] },
  });
  if (refund.paymentId) await syncPaymentStatus(refund.paymentId);
  return true;
}
