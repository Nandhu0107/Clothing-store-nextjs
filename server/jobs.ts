import "server-only";
import { db } from "@/lib/db";
import { releaseOrder } from "@/server/checkout";
import { refreshShipmentTracking } from "@/server/fulfilment";
import { sendOrderConfirmation } from "@/server/order-emails";
import type { ShippingProvider } from "@/server/shipping/provider";

// Housekeeping run by the cron route (app/api/cron/orders/route.ts).

/** Unpaid online orders past their payment window: expire and give stock back. */
export async function expireStaleOrders(now = new Date()): Promise<number> {
  const stale = await db.order.findMany({
    where: { status: "PENDING_PAYMENT", expiresAt: { lt: now } },
    select: { id: true },
    take: 200,
  });
  let expired = 0;
  for (const { id } of stale) if (await releaseOrder(id, "EXPIRED", now)) expired++;
  return expired;
}

/** Guest bags nobody has touched for `days` days. */
export async function deleteStaleGuestCarts(now = new Date(), days = 30): Promise<number> {
  const { count } = await db.cart.deleteMany({
    where: { userId: null, updatedAt: { lt: new Date(now.getTime() - days * 24 * 3600_000) } },
  });
  return count;
}

/**
 * Confirmation emails that didn't go out when the order was placed (sending
 * is retried for 3 days). Orders from the last 2 minutes are left to the
 * immediate send.
 */
export async function sendPendingConfirmationEmails(now = new Date()): Promise<number> {
  const orders = await db.order.findMany({
    where: {
      status: { in: ["PAID", "COD_CONFIRMED"] },
      confirmationEmailSentAt: null,
      placedAt: { lt: new Date(now.getTime() - 2 * 60_000), gt: new Date(now.getTime() - 3 * 24 * 3600_000) },
    },
    select: { id: true },
    take: 50,
  });
  let sent = 0;
  for (const { id } of orders) if (await sendOrderConfirmation(id)) sent++;
  return sent;
}

/**
 * Fallback for missed courier webhooks: asks the courier about shipments that
 * are still on the way and haven't been updated for 6 hours (25 per run).
 */
export async function syncShipmentTracking(provider: ShippingProvider | null, now = new Date()): Promise<number> {
  if (!provider) return 0;
  const stale = await db.shipment.findMany({
    where: {
      awb: { not: null },
      deliveredAt: null,
      updatedAt: { lt: new Date(now.getTime() - 6 * 60 * 60 * 1000) },
      createdAt: { gt: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000) },
      NOT: [{ status: { startsWith: "RTO" } }, { status: { in: ["CANCELED", "CANCELLED", "LOST", "DESTROYED"] } }],
    },
    orderBy: { updatedAt: "asc" },
    take: 25,
    select: { id: true },
  });
  let synced = 0;
  for (const shipment of stale) {
    try {
      await refreshShipmentTracking(shipment.id, provider);
      synced++;
    } catch (error) {
      console.error(`Tracking refresh failed for shipment ${shipment.id}`, error);
    }
  }
  return synced;
}
