import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { applyTrackingUpdate, markDelivered, shipOrder } from "@/server/fulfilment";
import { getGateway } from "@/server/payments/gateway";
import {
  approveReturn,
  markReturnReceived,
  refundReturn,
  rejectReturn,
  requestReturn,
  sendExchange,
} from "@/server/returns";
import { getShippingProvider } from "@/server/shipping/provider";
import { createFixtures } from "./fixtures";

let fx: Awaited<ReturnType<typeof createFixtures>>;
const couponIds: string[] = [];

beforeAll(async () => {
  process.env.PAYMENT_GATEWAY = "fake";
  process.env.SHIPPING_PROVIDER = "fake";
  fx = await createFixtures();
  await db.productVariant.update({ where: { id: fx.large.id }, data: { stock: 50 } });
  await db.productVariant.update({ where: { id: fx.medium.id }, data: { stock: 3 } });
});

afterAll(async () => {
  await fx.cleanup();
  await db.coupon.deleteMany({ where: { id: { in: couponIds } } });
  await db.$disconnect();
});

const DAY = 24 * 60 * 60 * 1000;
const stockOf = async (id: string) => (await db.productVariant.findUniqueOrThrow({ where: { id } })).stock;

/** A delivered order for a new shopper; returns its single item. */
async function delivered(options: Parameters<typeof fx.placedOrder>[0] = {}) {
  const placed = await fx.placedOrder(options);
  await shipOrder(placed.orderId, { provider: getShippingProvider() });
  await markDelivered(placed.orderId);
  const item = await db.orderItem.findFirstOrThrow({ where: { orderId: placed.orderId } });
  return { ...placed, item };
}

const ask = (orderItemId: string, extra: Partial<Parameters<typeof requestReturn>[1]> = {}) => ({
  orderItemId,
  type: "RETURN" as const,
  quantity: 1,
  reason: "Size too large",
  details: null,
  exchangeVariantId: null,
  ...extra,
});

describe("asking for a return", () => {
  it("accepts a return within the window, once per item", async () => {
    const { userId, item } = await delivered();
    const first = await requestReturn(userId, ask(item.id));
    expect(first.ok).toBe(true);
    expect(await requestReturn(userId, ask(item.id))).toEqual({
      ok: false,
      error: "This item already has a return request.",
    });
  });

  it("refuses before delivery, after the window, or for someone else", async () => {
    const shipped = await fx.placedOrder();
    const item = await db.orderItem.findFirstOrThrow({ where: { orderId: shipped.orderId } });
    expect(await requestReturn(shipped.userId, ask(item.id))).toEqual({
      ok: false,
      error: "Returns open once the order is delivered.",
    });

    const late = await delivered();
    const in8Days = new Date(Date.now() + 8 * DAY);
    expect(await requestReturn(late.userId, ask(late.item.id), in8Days)).toEqual({
      ok: false,
      error: "The return window for this order has closed.",
    });

    const stranger = await fx.createUser();
    expect(await requestReturn(stranger, ask(late.item.id))).toEqual({ ok: false, error: "Order not found." });
  });

  it("checks the reason, quantity and exchange size", async () => {
    const { userId, item } = await delivered();
    expect((await requestReturn(userId, ask(item.id, { reason: "Because" }))).ok).toBe(false);
    expect((await requestReturn(userId, ask(item.id, { quantity: 2 }))).ok).toBe(false);
    expect(await requestReturn(userId, ask(item.id, { type: "EXCHANGE", exchangeVariantId: item.variantId }))).toEqual({
      ok: false,
      error: "Choose the size you'd like instead.",
    });
    expect(await requestReturn(userId, ask(item.id, { type: "EXCHANGE", exchangeVariantId: fx.soldOut.id }))).toEqual({
      ok: false,
      error: "That size is out of stock. You can return the item for a refund instead.",
    });
  });
});

describe("handling a return", () => {
  it("books a pickup on approval and follows it", async () => {
    const { userId, item } = await delivered();
    const asked = await requestReturn(userId, ask(item.id));
    if (!asked.ok) throw new Error(asked.error);
    expect(await approveReturn(asked.returnId, { provider: getShippingProvider() })).toEqual({ ok: true, pickupBooked: true });
    const request = await db.returnRequest.findUniqueOrThrow({ where: { id: asked.returnId } });
    expect(request.status).toBe("APPROVED");
    const pickup = await db.shipment.findUniqueOrThrow({ where: { id: request.pickupShipmentId! } });
    expect(pickup.isReturn).toBe(true);

    await applyTrackingUpdate({ awb: pickup.awb!, status: "PICKED UP", events: [] });
    expect((await db.returnRequest.findUniqueOrThrow({ where: { id: asked.returnId } })).status).toBe("PICKED_UP");
    // A return pickup never changes the original order.
    expect((await db.order.findUniqueOrThrow({ where: { id: item.orderId } })).status).toBe("DELIVERED");
  });

  it("rejects with a note", async () => {
    const { userId, item } = await delivered();
    const asked = await requestReturn(userId, ask(item.id));
    if (!asked.ok) throw new Error(asked.error);
    expect(await rejectReturn(asked.returnId, "Worn and washed")).toBe(true);
    expect(await db.returnRequest.findUniqueOrThrow({ where: { id: asked.returnId } })).toMatchObject({
      status: "REJECTED",
      adminNote: "Worn and washed",
    });
    // A rejected request doesn't block a new one.
    expect((await requestReturn(userId, ask(item.id))).ok).toBe(true);
  });

  it("restocks on receipt and refunds what was paid online", async () => {
    const coupon = await db.coupon.create({
      data: { code: `R${randomUUID().slice(0, 8).toUpperCase()}`, type: "FLAT", value: 10000 },
    });
    couponIds.push(coupon.id);
    const { userId, item, orderId } = await delivered({ method: "PREPAID", quantity: 2, couponCode: coupon.code });
    const asked = await requestReturn(userId, ask(item.id));
    if (!asked.ok) throw new Error(asked.error);
    await approveReturn(asked.returnId, { provider: null });
    const before = await stockOf(fx.large.id);
    expect(await markReturnReceived(asked.returnId, { restock: true })).toBe(true);
    expect(await stockOf(fx.large.id)).toBe(before + 1);

    const refunded = await refundReturn(asked.returnId, { gateway: getGateway() });
    // 2 × ₹599 less ₹100 off, one of two units: (119800 − 10000) / 2.
    expect(refunded).toEqual({ ok: true, amountPaise: 54900, status: "PROCESSED" });
    const refund = await db.refund.findFirstOrThrow({ where: { orderId } });
    expect(refund).toMatchObject({ amountPaise: 54900, returnRequestId: asked.returnId });
    expect((await db.returnRequest.findUniqueOrThrow({ where: { id: asked.returnId } })).status).toBe("REFUNDED");
    expect((await refundReturn(asked.returnId, { gateway: getGateway() })).ok).toBe(false);
  });

  it("needs a payment reference to refund a cash-on-delivery return", async () => {
    const { userId, item } = await delivered();
    const asked = await requestReturn(userId, ask(item.id));
    if (!asked.ok) throw new Error(asked.error);
    await approveReturn(asked.returnId, { provider: null });
    await markReturnReceived(asked.returnId, { restock: false });
    expect(await refundReturn(asked.returnId, { gateway: getGateway() })).toEqual({
      ok: false,
      error: "Enter the UPI or bank reference of the refund you sent.",
    });
    const done = await refundReturn(asked.returnId, { gateway: getGateway(), manualReference: "UPI 99812" });
    expect(done).toMatchObject({ ok: true, status: "PROCESSED" });
  });

  it("sends the new size as a ₹0 order", async () => {
    const { userId, item } = await delivered();
    const asked = await requestReturn(userId, ask(item.id, { type: "EXCHANGE", exchangeVariantId: fx.medium.id }));
    if (!asked.ok) throw new Error(asked.error);
    await approveReturn(asked.returnId, { provider: null });
    await markReturnReceived(asked.returnId, { restock: true });
    const before = await stockOf(fx.medium.id);
    const sent = await sendExchange(asked.returnId);
    if (!sent.ok) throw new Error(sent.error);
    const replacement = await db.order.findUniqueOrThrow({
      where: { id: sent.replacementOrderId },
      include: { items: true },
    });
    expect(replacement).toMatchObject({ status: "PAID", totalPaise: 0, userId });
    expect(replacement.items[0]).toMatchObject({ variantId: fx.medium.id, size: "M", lineTotalPaise: 0 });
    expect(await stockOf(fx.medium.id)).toBe(before - 1);
    expect((await db.returnRequest.findUniqueOrThrow({ where: { id: asked.returnId } })).status).toBe("EXCHANGED");
  });

  it("refuses an exchange when the new size has sold out", async () => {
    const { userId, item } = await delivered();
    const asked = await requestReturn(userId, ask(item.id, { type: "EXCHANGE", exchangeVariantId: fx.medium.id }));
    if (!asked.ok) throw new Error(asked.error);
    await approveReturn(asked.returnId, { provider: null });
    await markReturnReceived(asked.returnId, { restock: false });
    await db.productVariant.update({ where: { id: fx.medium.id }, data: { stock: 0 } });
    expect(await sendExchange(asked.returnId)).toEqual({
      ok: false,
      error: "Size M is out of stock now. Refund the item instead.",
    });
    expect((await db.returnRequest.findUniqueOrThrow({ where: { id: asked.returnId } })).status).toBe("RECEIVED");
  });
});
