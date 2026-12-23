import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { addItem } from "@/server/cart";
import { cancelOrder } from "@/server/cancellations";
import { getCheckoutQuote, placeOrder, releaseOrder } from "@/server/checkout";
import { markDelivered, shipOrder } from "@/server/fulfilment";
import { markOrderPaid } from "@/server/payments";
import { getGateway } from "@/server/payments/gateway";
import { approveReturn, markReturnReceived, requestReturn, sendExchange } from "@/server/returns";
import { getShippingProvider } from "@/server/shipping/provider";
import { createFixtures } from "./fixtures";

// Product pages are cached for hours. Every stock change must expire the
// product's stock tag at once, or a sold-out size still looks available.
const expired = vi.hoisted(() => [] as string[]);
vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/cache")>()),
  revalidateTag: (tag: string, profile: unknown) => {
    expired.push(`${tag} ${JSON.stringify(profile)}`);
  },
}));

let fx: Awaited<ReturnType<typeof createFixtures>>;
let tag: string;

beforeAll(async () => {
  process.env.PAYMENT_GATEWAY = "fake";
  process.env.SHIPPING_PROVIDER = "fake";
  fx = await createFixtures();
  tag = `product-stock:${fx.product.id} {"expire":0}`;
});

afterAll(async () => {
  await fx.cleanup();
  await db.$disconnect();
});

const clear = () => expired.splice(0);

/** A prepaid order left unpaid. */
async function unpaidOrder() {
  const userId = randomUUID();
  await db.user.create({ data: { id: userId, name: "Stock Shopper", email: `stock-${userId}@example.test` } });
  const address = await fx.createAddressFor(userId);
  const added = await addItem({ userId }, fx.large.id, 1);
  if (!added.ok) throw new Error(added.error);
  const quote = await getCheckoutQuote(userId, { paymentMethod: "PREPAID" });
  const placed = await placeOrder(userId, {
    addressId: address.id,
    paymentMethod: "PREPAID",
    expectedTotalPaise: quote.totals.totalPaise,
  });
  if (!placed.ok || !placed.payment) throw new Error("order not placed");
  return { userId, orderId: placed.orderId, payment: placed.payment };
}

async function deliveredItem() {
  const placed = await fx.placedOrder();
  await shipOrder(placed.orderId, { provider: getShippingProvider() });
  await markDelivered(placed.orderId);
  const item = await db.orderItem.findFirstOrThrow({ where: { orderId: placed.orderId } });
  return { ...placed, item };
}

describe("product stock cache", () => {
  it("expires when an order reserves stock", async () => {
    clear();
    const { userId, orderId } = await unpaidOrder();
    expect(expired).toContain(tag);
    await db.order.deleteMany({ where: { id: orderId } });
    await db.user.deleteMany({ where: { id: userId } });
  });

  it("expires when an unpaid order ends and gives stock back", async () => {
    const { orderId } = await unpaidOrder();
    clear();
    expect(await releaseOrder(orderId, "EXPIRED")).toBe(true);
    expect(expired).toContain(tag);
  });

  it("expires when a late payment takes the stock again", async () => {
    const { orderId, payment } = await unpaidOrder();
    await releaseOrder(orderId, "EXPIRED");
    clear();
    const paid = await markOrderPaid(payment.gatewayOrderId, {
      paymentId: `pay_${randomUUID().slice(0, 14)}`,
      amountPaise: payment.amountPaise,
    });
    expect(paid.outcome).toBe("paid");
    expect(expired).toContain(tag);
  });

  it("expires when an order is cancelled", async () => {
    const { orderId } = await fx.placedOrder();
    clear();
    const result = await cancelOrder(orderId, { admin: true }, { gateway: getGateway() });
    expect(result.ok).toBe(true);
    expect(expired).toContain(tag);
  });

  it("expires when a return goes back into stock, and not otherwise", async () => {
    const kept = await deliveredItem();
    const notRestocked = await requestReturn(kept.userId, {
      orderItemId: kept.item.id, type: "RETURN", quantity: 1, reason: "Size too large", details: null, exchangeVariantId: null,
    });
    if (!notRestocked.ok) throw new Error(notRestocked.error);
    await approveReturn(notRestocked.returnId, { provider: getShippingProvider() });
    clear();
    expect(await markReturnReceived(notRestocked.returnId, { restock: false })).toBe(true);
    expect(expired).not.toContain(tag);

    const back = await deliveredItem();
    const restocked = await requestReturn(back.userId, {
      orderItemId: back.item.id, type: "RETURN", quantity: 1, reason: "Size too large", details: null, exchangeVariantId: null,
    });
    if (!restocked.ok) throw new Error(restocked.error);
    await approveReturn(restocked.returnId, { provider: getShippingProvider() });
    clear();
    expect(await markReturnReceived(restocked.returnId, { restock: true })).toBe(true);
    expect(expired).toContain(tag);
  });

  it("expires when an exchange takes the new size", async () => {
    const { userId, item } = await deliveredItem();
    const request = await requestReturn(userId, {
      orderItemId: item.id, type: "EXCHANGE", quantity: 1, reason: "Size too large", details: null, exchangeVariantId: fx.medium.id,
    });
    if (!request.ok) throw new Error(request.error);
    await approveReturn(request.returnId, { provider: getShippingProvider() });
    await markReturnReceived(request.returnId, { restock: false });
    clear();
    const sent = await sendExchange(request.returnId);
    expect(sent.ok).toBe(true);
    expect(expired).toContain(tag);
  });
});
