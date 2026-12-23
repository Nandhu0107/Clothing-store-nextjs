import "server-only";
import type { RefundStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { CANCELLABLE } from "@/lib/orders/status";
import { restoreStockAndCoupon } from "@/server/checkout";
import { expireOrderStock } from "@/server/stock-cache";
import type { Gateway } from "@/server/payments/gateway";
import { startRefund } from "@/server/refunds";

// Cancelling an order before it ships: stock and coupon use go back, and a
// paid order is refunded in full.

export type CancelResult =
  | { ok: true; refund: { status: RefundStatus; amountPaise: number } | null }
  | { ok: false; error: string };

export async function cancelOrder(
  orderId: string,
  actor: { userId: string } | { admin: true },
  deps: { gateway: Gateway | null; now?: Date; reason?: string },
): Promise<CancelResult> {
  const now = deps.now ?? new Date();
  const order = await db.order.findUnique({
    where: { id: orderId },
    select: { userId: true, status: true },
  });
  if (!order || ("userId" in actor && order.userId !== actor.userId)) {
    return { ok: false, error: "Order not found." };
  }
  if (!CANCELLABLE.includes(order.status)) {
    return {
      ok: false,
      error: ["SHIPPED", "OUT_FOR_DELIVERY"].includes(order.status)
        ? "This order has shipped, so it can't be cancelled. You can return it after delivery."
        : "This order can't be cancelled.",
    };
  }

  const cancelled = await db.$transaction(async (tx) => {
    const { count } = await tx.order.updateMany({
      where: { id: orderId, status: { in: [...CANCELLABLE] } },
      data: { status: "CANCELLED", cancelledAt: now },
    });
    if (count === 0) return false;
    await restoreStockAndCoupon(tx, orderId);
    return true;
  });
  if (!cancelled) return { ok: false, error: "This order can't be cancelled." };
  await expireOrderStock(orderId);

  const payment = await db.payment.findFirst({ where: { orderId, status: "CAPTURED" } });
  if (!payment) return { ok: true, refund: null };
  const who = "admin" in actor ? "the store" : "the customer";
  const refund = await startRefund(
    {
      orderId,
      paymentId: payment.id,
      amountPaise: payment.amountPaise,
      reason: deps.reason ? `Cancelled by ${who}: ${deps.reason}` : `Cancelled by ${who}`,
    },
    deps.gateway,
  );
  return {
    ok: true,
    refund: refund.ok ? { status: refund.status, amountPaise: payment.amountPaise } : null,
  };
}
