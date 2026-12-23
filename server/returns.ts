import "server-only";
import type { ReturnType as ReturnKind } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { allocateDiscount } from "@/lib/invoice";
import { isReturnOpen, refundForUnits, RETURN_REASONS } from "@/lib/returns";
import { reserveStock } from "@/server/checkout";
import { expireProductStock } from "@/server/stock-cache";
import { shipmentRequestFor } from "@/server/fulfilment";
import type { Gateway } from "@/server/payments/gateway";
import { recordManualRefund, startRefund } from "@/server/refunds";
import { getBusinessSettings } from "@/server/settings";
import type { ShippingProvider } from "@/server/shipping/provider";

// Returns and size exchanges, per order item:
// REQUESTED → APPROVED (pickup booked) → PICKED_UP → RECEIVED → REFUNDED | EXCHANGED,
// or REQUESTED → REJECTED. Every step is a guarded status change.

export type ReturnInput = {
  orderItemId: string;
  type: ReturnKind;
  quantity: number;
  reason: string;
  details: string | null;
  exchangeVariantId: string | null;
};

type Fail = { ok: false; error: string };

export async function requestReturn(
  userId: string,
  input: ReturnInput,
  now = new Date(),
): Promise<{ ok: true; returnId: string } | Fail> {
  const item = await db.orderItem.findUnique({
    where: { id: input.orderItemId },
    include: {
      order: { select: { id: true, userId: true, status: true, deliveredAt: true } },
      returns: { where: { status: { not: "REJECTED" } }, select: { id: true } },
    },
  });
  if (!item || item.order.userId !== userId) return { ok: false, error: "Order not found." };
  if (item.order.status !== "DELIVERED") return { ok: false, error: "Returns open once the order is delivered." };
  const { returnWindowDays } = await getBusinessSettings();
  if (!isReturnOpen(item.order.deliveredAt, now, returnWindowDays)) {
    return { ok: false, error: "The return window for this order has closed." };
  }
  if (!(RETURN_REASONS as readonly string[]).includes(input.reason)) return { ok: false, error: "Choose a reason." };
  if (item.returns.length > 0) return { ok: false, error: "This item already has a return request." };
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > item.quantity) {
    return { ok: false, error: "Choose how many to return." };
  }

  let exchangeVariantId: string | null = null;
  if (input.type === "EXCHANGE") {
    const wanted = input.exchangeVariantId
      ? await db.productVariant.findUnique({ where: { id: input.exchangeVariantId } })
      : null;
    if (!wanted || wanted.id === item.variantId || wanted.productId !== item.productId || !wanted.isActive) {
      return { ok: false, error: "Choose the size you'd like instead." };
    }
    if (wanted.stock < input.quantity) {
      return { ok: false, error: "That size is out of stock. You can return the item for a refund instead." };
    }
    exchangeVariantId = wanted.id;
  }

  const created = await db.returnRequest.create({
    data: {
      orderId: item.order.id,
      orderItemId: item.id,
      userId,
      type: input.type,
      quantity: input.quantity,
      reason: input.reason,
      details: input.details?.trim().slice(0, 1000) || null,
      exchangeVariantId,
    },
  });
  return { ok: true, returnId: created.id };
}

export async function approveReturn(
  returnId: string,
  deps: { provider: ShippingProvider | null },
): Promise<{ ok: true; pickupBooked: boolean } | Fail> {
  const { count } = await db.returnRequest.updateMany({
    where: { id: returnId, status: "REQUESTED" },
    data: { status: "APPROVED" },
  });
  if (count === 0) return { ok: false, error: "This request isn't waiting for a decision." };
  if (!deps.provider) return { ok: true, pickupBooked: false };

  const request = await db.returnRequest.findUniqueOrThrow({ where: { id: returnId } });
  try {
    const booked = await deps.provider.createReturnPickup(
      await shipmentRequestFor(request.orderId, {
        onlyItem: { orderItemId: request.orderItemId, quantity: request.quantity },
      }),
    );
    const shipment = await db.shipment.create({
      data: {
        orderId: request.orderId,
        isReturn: true,
        shiprocketOrderId: booked.providerOrderId,
        shiprocketShipmentId: booked.providerShipmentId,
        awb: booked.awb,
        courierName: booked.courierName,
        labelUrl: booked.labelUrl,
        trackingUrl: booked.trackingUrl,
        pickupScheduledAt: booked.pickupScheduledAt,
        status: "PICKUP SCHEDULED",
      },
    });
    await db.returnRequest.update({ where: { id: returnId }, data: { pickupShipmentId: shipment.id } });
    return { ok: true, pickupBooked: true };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "unknown error";
    console.error(`Return ${returnId}: pickup booking failed`, error);
    await db.returnRequest.update({
      where: { id: returnId },
      data: { adminNote: `Pickup booking failed: ${reason}. Arrange it in the courier panel.` },
    });
    return { ok: true, pickupBooked: false };
  }
}

export async function rejectReturn(returnId: string, note: string, now = new Date()): Promise<boolean> {
  const { count } = await db.returnRequest.updateMany({
    where: { id: returnId, status: "REQUESTED" },
    data: { status: "REJECTED", adminNote: note.trim().slice(0, 500) || null, resolvedAt: now },
  });
  return count === 1;
}

export async function markReturnReceived(returnId: string, options: { restock: boolean }): Promise<boolean> {
  let restockedProductId: string | null = null;
  const received = await db.$transaction(async (tx) => {
    const { count } = await tx.returnRequest.updateMany({
      where: { id: returnId, status: { in: ["APPROVED", "PICKED_UP"] } },
      data: { status: "RECEIVED" },
    });
    if (count === 0) return false;
    if (options.restock) {
      const request = await tx.returnRequest.findUniqueOrThrow({
        where: { id: returnId },
        include: { orderItem: { select: { variantId: true, productId: true } } },
      });
      const variantId = request.orderItem.variantId;
      if (variantId) {
        await tx.productVariant.update({ where: { id: variantId }, data: { stock: { increment: request.quantity } } });
        await tx.stockMovement.create({
          data: { variantId, change: request.quantity, reason: "RETURN_RECEIVED", orderId: request.orderId },
        });
        restockedProductId = request.orderItem.productId;
      }
    }
    return true;
  });
  expireProductStock([restockedProductId]);
  return received;
}

/** What the customer paid for the returned units (delivery charges excluded). */
export async function returnRefundAmount(returnId: string): Promise<number> {
  const request = await db.returnRequest.findUniqueOrThrow({
    where: { id: returnId },
    include: { order: { include: { items: { orderBy: { id: "asc" } } } } },
  });
  const { items, discountPaise } = request.order;
  const shares = allocateDiscount(items.map((i) => i.lineTotalPaise), discountPaise);
  const index = items.findIndex((i) => i.id === request.orderItemId);
  const item = items[index];
  return refundForUnits(
    { lineTotalPaise: item.lineTotalPaise, quantity: item.quantity, discountSharePaise: shares[index] },
    request.quantity,
  );
}

export async function refundReturn(
  returnId: string,
  deps: { gateway: Gateway | null; manualReference?: string; now?: Date },
): Promise<{ ok: true; amountPaise: number; status: "PROCESSED" | "PENDING" | "FAILED" } | Fail> {
  const now = deps.now ?? new Date();
  const request = await db.returnRequest.findUnique({
    where: { id: returnId },
    include: { order: { select: { id: true, number: true, payments: { where: { status: { in: ["CAPTURED", "PARTIALLY_REFUNDED"] } } } } } },
  });
  if (!request || request.status !== "RECEIVED") {
    return { ok: false, error: "Refunds are made once the returned item is received." };
  }
  const payment = request.order.payments[0];
  const reference = deps.manualReference?.trim();
  if (!payment && !reference) {
    return { ok: false, error: "Enter the UPI or bank reference of the refund you sent." };
  }
  const amountPaise = await returnRefundAmount(returnId);

  const { count } = await db.returnRequest.updateMany({
    where: { id: returnId, status: "RECEIVED" },
    data: { status: "REFUNDED", refundAmountPaise: amountPaise, resolvedAt: now },
  });
  if (count === 0) return { ok: false, error: "Refunds are made once the returned item is received." };

  const reason = `Return for order #${request.order.number}`;
  if (payment) {
    const refund = await startRefund(
      { orderId: request.orderId, paymentId: payment.id, amountPaise, reason, returnRequestId: returnId },
      deps.gateway,
    );
    if (!refund.ok) {
      await db.returnRequest.update({
        where: { id: returnId },
        data: { status: "RECEIVED", refundAmountPaise: null, resolvedAt: null },
      });
      return refund;
    }
    return { ok: true, amountPaise, status: refund.status };
  }
  await recordManualRefund({ orderId: request.orderId, amountPaise, reference: reference!, reason, returnRequestId: returnId });
  return { ok: true, amountPaise, status: "PROCESSED" };
}

/** Sends the exchange size as a new ₹0 order that goes through normal shipping. */
export async function sendExchange(
  returnId: string,
  now = new Date(),
): Promise<{ ok: true; replacementOrderId: string } | Fail> {
  const request = await db.returnRequest.findUnique({
    where: { id: returnId },
    include: { order: true },
  });
  if (!request || request.status !== "RECEIVED" || request.type !== "EXCHANGE" || !request.exchangeVariantId) {
    return { ok: false, error: "This exchange isn't ready to send." };
  }
  const variant = await db.productVariant.findUniqueOrThrow({
    where: { id: request.exchangeVariantId },
    include: { product: { include: { images: { orderBy: { position: "asc" }, take: 1 } } } },
  });

  const OUT_OF_STOCK = "out of stock";
  try {
    const replacementOrderId = await db.$transaction(async (tx) => {
      const { count } = await tx.returnRequest.updateMany({
        where: { id: returnId, status: "RECEIVED" },
        data: { status: "EXCHANGED", resolvedAt: now },
      });
      if (count === 0) throw new Error("claimed");
      if (!(await reserveStock(tx, variant.id, request.quantity))) throw new Error(OUT_OF_STOCK);
      const original = request.order;
      const order = await tx.order.create({
        data: {
          userId: request.userId,
          status: "PAID",
          paymentMethod: "PREPAID",
          email: original.email,
          phone: original.phone,
          shippingAddress: original.shippingAddress as object,
          subtotalPaise: 0,
          totalPaise: 0,
          customerNote: `Exchange for order #${original.number}`,
          placedAt: now,
          items: {
            create: {
              variantId: variant.id,
              productId: variant.productId,
              productName: variant.product.name,
              productSlug: variant.product.slug,
              size: variant.size,
              color: variant.color,
              sku: variant.sku,
              imageUrl: variant.product.images[0]?.url ?? null,
              hsnCode: variant.product.hsnCode,
              gstRateBps: variant.product.gstRateBps,
              unitPricePaise: 0,
              mrpPaise: variant.mrpPaise,
              quantity: request.quantity,
              lineTotalPaise: 0,
            },
          },
        },
      });
      await tx.stockMovement.create({
        data: { variantId: variant.id, change: -request.quantity, reason: "ORDER_RESERVED", orderId: order.id },
      });
      await tx.returnRequest.update({ where: { id: returnId }, data: { replacementOrderId: order.id } });
      return order.id;
    });
    expireProductStock([variant.productId]);
    return { ok: true, replacementOrderId };
  } catch (error) {
    if (error instanceof Error && error.message === OUT_OF_STOCK) {
      return { ok: false, error: `Size ${variant.size} is out of stock now. Refund the item instead.` };
    }
    if (error instanceof Error && error.message === "claimed") {
      return { ok: false, error: "This exchange isn't ready to send." };
    }
    throw error;
  }
}
