import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  applyTrackingUpdate,
  markDelivered,
  markPacked,
  refreshShipmentTracking,
  shipOrder,
} from "@/server/fulfilment";
import { getShippingProvider, type ShippingProvider } from "@/server/shipping/provider";
import { createFixtures } from "./fixtures";

let fx: Awaited<ReturnType<typeof createFixtures>>;
let fake: ShippingProvider;

beforeAll(async () => {
  process.env.PAYMENT_GATEWAY = "fake";
  process.env.SHIPPING_PROVIDER = "fake";
  fake = getShippingProvider()!;
  fx = await createFixtures();
});

afterAll(async () => {
  await fx.cleanup();
  await db.$disconnect();
});

const orderOf = (id: string) => db.order.findUniqueOrThrow({ where: { id }, include: { shipments: true } });

describe("packing and shipping", () => {
  it("packs a confirmed order once", async () => {
    const { orderId } = await fx.placedOrder();
    expect(await markPacked(orderId)).toBe(true);
    expect(await markPacked(orderId)).toBe(false);
    expect((await orderOf(orderId)).status).toBe("PACKED");
  });

  it("books the courier, records the AWB and gives an invoice number", async () => {
    const { orderId } = await fx.placedOrder({ method: "PREPAID" });
    const result = await shipOrder(orderId, { provider: fake });
    expect(result.ok).toBe(true);
    const order = await orderOf(orderId);
    expect(order.status).toBe("SHIPPED");
    expect(order.shippedAt).not.toBeNull();
    expect(order.invoiceNumber).toMatch(/^INV\d{4}-\d{6}$/);
    expect(order.shipments).toHaveLength(1);
    expect(order.shipments[0]).toMatchObject({ isReturn: false, courierName: "Test Courier" });
    expect(order.shipments[0].awb).toMatch(/^FAKE\d{10}$/);
  });

  it("can't ship the same order twice", async () => {
    const { orderId } = await fx.placedOrder();
    expect((await shipOrder(orderId, { provider: fake })).ok).toBe(true);
    expect(await shipOrder(orderId, { provider: fake })).toEqual({ ok: false, error: "This order can't be shipped now." });
    expect((await orderOf(orderId)).shipments).toHaveLength(1);
  });

  it("numbers invoices one after another", async () => {
    const a = await fx.placedOrder();
    const b = await fx.placedOrder();
    await shipOrder(a.orderId, { provider: fake });
    await shipOrder(b.orderId, { provider: fake });
    const n = async (id: string) => Number((await orderOf(id)).invoiceNumber!.slice(-6));
    expect(await n(b.orderId)).toBe((await n(a.orderId)) + 1);
  });

  it("puts the order back when the courier booking fails", async () => {
    const { orderId } = await fx.placedOrder();
    await markPacked(orderId);
    const failing: ShippingProvider = {
      ...fake,
      createShipment: async () => {
        throw new Error("wallet balance low");
      },
    };
    const result = await shipOrder(orderId, { provider: failing });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toContain("wallet balance low");
    const order = await orderOf(orderId);
    expect(order.status).toBe("PACKED");
    expect(order.shipments).toHaveLength(0);
    expect(order.invoiceNumber).toBeNull();
  });

  it("ships by hand without a courier service", async () => {
    const { orderId } = await fx.placedOrder();
    expect(await shipOrder(orderId, { provider: null })).toEqual({
      ok: false,
      error: "Enter the courier name and AWB number.",
    });
    const awb = `MAN${Date.now()}`;
    const result = await shipOrder(orderId, {
      provider: null,
      manual: { courierName: "India Post", awb, trackingUrl: null },
    });
    expect(result.ok).toBe(true);
    expect((await orderOf(orderId)).shipments[0]).toMatchObject({ awb, courierName: "India Post" });
  });

  it("won't ship an unpaid order", async () => {
    const { orderId } = await fx.placedOrder();
    await db.order.update({ where: { id: orderId }, data: { status: "PENDING_PAYMENT" } });
    expect((await shipOrder(orderId, { provider: fake })).ok).toBe(false);
  });
});

describe("tracking", () => {
  async function shipped() {
    const { orderId } = await fx.placedOrder();
    await shipOrder(orderId, { provider: fake });
    const order = await orderOf(orderId);
    return { orderId, awb: order.shipments[0].awb!, shipmentId: order.shipments[0].id };
  }
  const event = (status: string, at: string) => ({ at, status, location: "Hub", activity: status });

  it("moves the order forward and records delivery", async () => {
    const { orderId, awb } = await shipped();
    await applyTrackingUpdate({ awb, status: "OUT FOR DELIVERY", events: [event("OUT FOR DELIVERY", "2026-12-16 09:00")] });
    expect((await orderOf(orderId)).status).toBe("OUT_FOR_DELIVERY");
    const result = await applyTrackingUpdate({ awb, status: "DELIVERED", events: [event("DELIVERED", "2026-12-16 15:00")] });
    expect(result).toMatchObject({ matched: true, orderStatus: "DELIVERED" });
    const order = await orderOf(orderId);
    expect(order.status).toBe("DELIVERED");
    expect(order.deliveredAt).not.toBeNull();
  });

  it("never moves back, and keeps each event once", async () => {
    const { orderId, awb } = await shipped();
    const delivered = event("DELIVERED", "2026-12-16 15:00");
    await applyTrackingUpdate({ awb, status: "DELIVERED", events: [delivered] });
    await applyTrackingUpdate({ awb, status: "IN TRANSIT", events: [delivered, event("IN TRANSIT", "2026-12-15 20:00")] });
    const order = await orderOf(orderId);
    expect(order.status).toBe("DELIVERED");
    expect(order.shipments[0].trackingEvents).toHaveLength(2);
  });

  it("ignores an AWB it doesn't know", async () => {
    expect(await applyTrackingUpdate({ awb: "NOPE123", status: "DELIVERED", events: [] })).toEqual({ matched: false });
  });

  it("refreshes from the courier", async () => {
    const { orderId, shipmentId } = await shipped();
    for (let i = 0; i < 4; i++) await refreshShipmentTracking(shipmentId, fake);
    expect((await orderOf(orderId)).status).toBe("DELIVERED");
  });

  it("lets the admin mark a shipped order delivered", async () => {
    const { orderId } = await shipped();
    expect(await markDelivered(orderId)).toBe(true);
    expect(await markDelivered(orderId)).toBe(false);
    expect((await orderOf(orderId)).status).toBe("DELIVERED");
  });
});
