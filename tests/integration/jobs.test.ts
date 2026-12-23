import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { addItem } from "@/server/cart";
import { getCheckoutQuote, placeOrder } from "@/server/checkout";
import { deleteStaleGuestCarts, expireStaleOrders, sendPendingConfirmationEmails } from "@/server/jobs";
import { createFixtures } from "./fixtures";

let fx: Awaited<ReturnType<typeof createFixtures>>;

beforeAll(async () => {
  process.env.PAYMENT_GATEWAY = "fake";
  delete process.env.RESEND_API_KEY;
  fx = await createFixtures();
});

afterAll(async () => {
  await fx.cleanup();
  await db.$disconnect();
});

async function placed(paymentMethod: "PREPAID" | "COD") {
  const userId = await fx.createUser();
  const address = await fx.createAddressFor(userId);
  await addItem({ userId }, fx.large.id, 1);
  const quote = await getCheckoutQuote(userId, { paymentMethod });
  const result = await placeOrder(userId, {
    addressId: address.id,
    paymentMethod,
    expectedTotalPaise: quote.totals.totalPaise,
  });
  if (!result.ok) throw new Error(result.error);
  return result.orderId;
}

const stockOf = async () => (await db.productVariant.findUniqueOrThrow({ where: { id: fx.large.id } })).stock;

describe("expireStaleOrders", () => {
  it("expires unpaid orders past their payment window and returns their stock", async () => {
    await db.productVariant.update({ where: { id: fx.large.id }, data: { stock: 50 } });
    const orderId = await placed("PREPAID");
    expect(await stockOf()).toBe(49);

    expect(await expireStaleOrders(new Date(Date.now() + 10 * 60_000))).toBe(0);
    expect(await expireStaleOrders(new Date(Date.now() + 31 * 60_000))).toBeGreaterThanOrEqual(1);
    expect((await db.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe("EXPIRED");
    expect(await stockOf()).toBe(50);
  });
});

describe("deleteStaleGuestCarts", () => {
  it("deletes guest bags untouched for 30 days and keeps the rest", async () => {
    const old = fx.guestToken();
    const fresh = fx.guestToken();
    await addItem({ guestToken: old }, fx.large.id, 1);
    await addItem({ guestToken: fresh }, fx.large.id, 1);
    await db.cart.update({
      where: { guestToken: old },
      data: { updatedAt: new Date(Date.now() - 31 * 24 * 3600_000) },
    });

    expect(await deleteStaleGuestCarts(new Date())).toBeGreaterThanOrEqual(1);
    expect(await db.cart.findUnique({ where: { guestToken: old } })).toBeNull();
    expect(await db.cart.findUnique({ where: { guestToken: fresh } })).not.toBeNull();
    await db.cart.delete({ where: { guestToken: fresh } });
  });
});

describe("sendPendingConfirmationEmails", () => {
  it("sends the confirmation for a placed order once", async () => {
    await db.productVariant.update({ where: { id: fx.large.id }, data: { stock: 50 } });
    const orderId = await placed("COD");
    const later = new Date(Date.now() + 5 * 60_000);
    expect(await sendPendingConfirmationEmails(later)).toBeGreaterThanOrEqual(1);
    const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(order.confirmationEmailSentAt).not.toBeNull();
    // Nothing left to send for it.
    const again = await sendPendingConfirmationEmails(later);
    const stillSent = await db.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(stillSent.confirmationEmailSentAt).toEqual(order.confirmationEmailSentAt);
    expect(again).toBe(0);
  });
});

describe("syncShipmentTracking", () => {
  it("polls shipments that haven't been updated for a while", async () => {
    process.env.SHIPPING_PROVIDER = "fake";
    const { getShippingProvider } = await import("@/server/shipping/provider");
    const { shipOrder } = await import("@/server/fulfilment");
    const { syncShipmentTracking } = await import("@/server/jobs");
    const provider = getShippingProvider()!;
    const { orderId } = await fx.placedOrder();
    await shipOrder(orderId, { provider });
    const shipment = await db.shipment.findFirstOrThrow({ where: { orderId } });

    const now = new Date();
    const statusNow = async () => (await db.shipment.findUniqueOrThrow({ where: { id: shipment.id } })).status;
    const before = await statusNow();
    // Fresh shipments are left alone. (Older shipments from other runs may
    // be polled too, so check this one, not the count.)
    await syncShipmentTracking(provider, now);
    expect(await statusNow()).toBe(before);
    // Oldest first, 25 at a time: age it past any others, inside the 30-day window.
    await db.shipment.update({ where: { id: shipment.id }, data: { updatedAt: new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000) } });
    expect(await syncShipmentTracking(provider, now)).toBeGreaterThanOrEqual(1);
    expect(await statusNow()).toBe("PICKED UP");
  });
});
