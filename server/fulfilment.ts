import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { OrderStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { financialYear, formatInvoiceNumber } from "@/lib/invoice";
import { nextOrderStatus, stageFromCourierStatus } from "@/lib/shipping/status";
import { getBusinessSettings } from "@/server/settings";
import type {
  ShipmentBooked,
  ShipmentRequest,
  ShippingProvider,
  ShipTo,
  TrackingEvent,
} from "@/server/shipping/provider";

// Packing, shipping, tracking and delivery. Every status change names the
// status it expects, so repeats and races change nothing.

const SHIPPABLE: OrderStatus[] = ["PAID", "COD_CONFIRMED", "PACKED"];

export type ShipResult = { ok: true; shipmentId: string; invoiceNumber: string } | { ok: false; error: string };

export async function markPacked(orderId: string): Promise<boolean> {
  const { count } = await db.order.updateMany({
    where: { id: orderId, status: { in: ["PAID", "COD_CONFIRMED"] } },
    data: { status: "PACKED" },
  });
  return count === 1;
}

type AddressSnapshot = {
  fullName: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
};

export function shipToFromSnapshot(snapshot: unknown, email: string): ShipTo {
  const a = snapshot as AddressSnapshot;
  return {
    name: a.fullName,
    phone: a.phone,
    email,
    line1: a.line1,
    line2: [a.line2, a.landmark].filter(Boolean).join(", ") || null,
    city: a.city,
    state: a.state,
    pincode: a.pincode,
  };
}

/** Builds the courier booking for some or all of an order's items. */
export async function shipmentRequestFor(
  orderId: string,
  options: { onlyItem?: { orderItemId: string; quantity: number } } = {},
): Promise<ShipmentRequest> {
  const [order, business] = await Promise.all([
    db.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } }),
    getBusinessSettings(),
  ]);
  const items = options.onlyItem
    ? order.items
        .filter((i) => i.id === options.onlyItem!.orderItemId)
        .map((i) => ({ ...i, quantity: options.onlyItem!.quantity }))
    : order.items;
  const variants = await db.productVariant.findMany({
    where: { id: { in: items.flatMap((i) => (i.variantId ? [i.variantId] : [])) } },
    select: { id: true, weightGrams: true },
  });
  const weightOf = (variantId: string | null) => variants.find((v) => v.id === variantId)?.weightGrams ?? 300;
  const subTotalPaise = items.reduce((sum, i) => sum + i.unitPricePaise * i.quantity, 0);

  return {
    reference: options.onlyItem ? `${order.number}-R${Date.now().toString(36)}` : String(order.number),
    orderDate: order.placedAt ?? order.createdAt,
    pickupLocation: business.pickupLocation,
    customer: shipToFromSnapshot(order.shippingAddress, order.email),
    items: items.map((i) => ({
      name: `${i.productName} (${i.color}, ${i.size})`,
      sku: i.sku,
      units: i.quantity,
      sellingPricePaise: i.unitPricePaise,
      hsn: i.hsnCode,
    })),
    paymentMethod: options.onlyItem ? "PREPAID" : order.paymentMethod,
    subTotalPaise: options.onlyItem ? subTotalPaise : order.totalPaise - order.shippingPaise,
    shippingPaise: options.onlyItem ? 0 : order.shippingPaise,
    discountPaise: options.onlyItem ? 0 : order.discountPaise,
    weightGrams: items.reduce((sum, i) => sum + weightOf(i.variantId) * i.quantity, 0),
    dimensionsCm: {
      length: business.parcelLengthCm,
      breadth: business.parcelBreadthCm,
      height: business.parcelHeightCm,
    },
  };
}

/** Gives the order the next invoice number of the financial year, once. */
export async function assignInvoiceNumber(
  tx: Prisma.TransactionClient,
  orderId: string,
  now: Date,
): Promise<string> {
  const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { invoiceNumber: true } });
  if (order.invoiceNumber) return order.invoiceNumber;
  const fy = financialYear(now);
  // A single INSERT … ON CONFLICT DO UPDATE: concurrent callers get distinct numbers.
  const counter = await tx.invoiceCounter.upsert({
    where: { financialYear: fy },
    create: { financialYear: fy, lastNumber: 1 },
    update: { lastNumber: { increment: 1 } },
  });
  const invoiceNumber = formatInvoiceNumber(fy, counter.lastNumber);
  await tx.order.update({ where: { id: orderId }, data: { invoiceNumber, invoicedAt: now } });
  return invoiceNumber;
}

export async function shipOrder(
  orderId: string,
  deps: {
    provider: ShippingProvider | null;
    manual?: { courierName: string; awb: string; trackingUrl: string | null };
    now?: Date;
  },
): Promise<ShipResult> {
  const now = deps.now ?? new Date();
  const order = await db.order.findUnique({ where: { id: orderId }, select: { status: true } });
  if (!order || !SHIPPABLE.includes(order.status)) {
    return { ok: false, error: "This order can't be shipped now." };
  }
  const manual = deps.provider ? null : deps.manual;
  if (!deps.provider) {
    if (!manual?.courierName.trim() || !manual.awb.trim()) {
      return { ok: false, error: "Enter the courier name and AWB number." };
    }
    if (await db.shipment.findUnique({ where: { awb: manual.awb.trim() } })) {
      return { ok: false, error: "That AWB number is already used." };
    }
  }

  // Claim the order first, so a second click can't book a second courier.
  const from = order.status;
  const { count } = await db.order.updateMany({ where: { id: orderId, status: from }, data: { status: "SHIPPED" } });
  if (count === 0) return { ok: false, error: "This order can't be shipped now." };
  const putBack = () => db.order.updateMany({ where: { id: orderId, status: "SHIPPED" }, data: { status: from } });

  let booked: ShipmentBooked;
  try {
    booked = deps.provider
      ? await deps.provider.createShipment(await shipmentRequestFor(orderId))
      : {
          providerOrderId: "",
          providerShipmentId: "",
          awb: manual!.awb.trim(),
          courierName: manual!.courierName.trim(),
          labelUrl: null,
          trackingUrl: manual!.trackingUrl?.trim() || null,
          pickupScheduledAt: null,
        };
  } catch (error) {
    await putBack();
    const reason = error instanceof Error ? error.message : "unknown error";
    console.error(`Shipping order ${orderId} failed`, error);
    return {
      ok: false,
      error: `The courier booking failed: ${reason}. Check the Shiprocket panel for a half-made booking before trying again.`,
    };
  }

  try {
    return await db.$transaction(async (tx) => {
      const shipment = await tx.shipment.create({
        data: {
          orderId,
          shiprocketOrderId: booked.providerOrderId || null,
          shiprocketShipmentId: booked.providerShipmentId || null,
          awb: booked.awb,
          courierName: booked.courierName,
          labelUrl: booked.labelUrl,
          trackingUrl: booked.trackingUrl,
          pickupScheduledAt: booked.pickupScheduledAt,
          status: deps.provider ? "AWB ASSIGNED" : "SHIPPED",
        },
      });
      await tx.order.update({ where: { id: orderId }, data: { shippedAt: now } });
      const invoiceNumber = await assignInvoiceNumber(tx, orderId, now);
      return { ok: true as const, shipmentId: shipment.id, invoiceNumber };
    });
  } catch (error) {
    await putBack();
    console.error(`Order ${orderId}: courier booked (AWB ${booked.awb}) but saving failed`, error);
    return { ok: false, error: `The courier was booked (AWB ${booked.awb}) but saving failed. Contact support before retrying.` };
  }
}

const eventKey = (e: TrackingEvent) => `${e.at}|${e.status}`;

export type TrackingResult =
  | { matched: false }
  | { matched: true; orderId: string; isReturn: boolean; orderStatus?: OrderStatus };

/** Applies a courier status update (webhook or poll) to the shipment and its order. */
export async function applyTrackingUpdate(
  update: { awb: string; status: string; events: TrackingEvent[] },
  now = new Date(),
): Promise<TrackingResult> {
  const shipment = await db.shipment.findUnique({
    where: { awb: update.awb },
    include: { order: { select: { id: true, status: true } } },
  });
  if (!shipment) return { matched: false };

  const known = Array.isArray(shipment.trackingEvents) ? (shipment.trackingEvents as TrackingEvent[]) : [];
  const seen = new Set(known.map(eventKey));
  const events = [...known, ...update.events.filter((e) => e.status && !seen.has(eventKey(e)))];
  const stage = stageFromCourierStatus(update.status);
  await db.shipment.update({
    where: { id: shipment.id },
    data: {
      status: update.status || shipment.status,
      trackingEvents: events as Prisma.InputJsonValue,
      ...(stage === "DELIVERED" && !shipment.deliveredAt ? { deliveredAt: now } : {}),
    },
  });

  if (shipment.isReturn) {
    if (stage === "SHIPPED" || stage === "OUT_FOR_DELIVERY" || stage === "DELIVERED") {
      await db.returnRequest.updateMany({
        where: { pickupShipmentId: shipment.id, status: "APPROVED" },
        data: { status: "PICKED_UP" },
      });
    }
    return { matched: true, orderId: shipment.orderId, isReturn: true };
  }

  const next = nextOrderStatus(shipment.order.status, stage);
  if (next) {
    const { count } = await db.order.updateMany({
      where: { id: shipment.orderId, status: shipment.order.status },
      data: { status: next, ...(next === "DELIVERED" ? { deliveredAt: now } : {}) },
    });
    if (count === 1) return { matched: true, orderId: shipment.orderId, isReturn: false, orderStatus: next };
  }
  return { matched: true, orderId: shipment.orderId, isReturn: false };
}

export async function refreshShipmentTracking(shipmentId: string, provider: ShippingProvider) {
  const shipment = await db.shipment.findUniqueOrThrow({ where: { id: shipmentId } });
  if (!shipment.awb) return { matched: false } as const;
  const latest = await provider.track(shipment.awb, shipment.status);
  if (!latest.status) return { matched: true, orderId: shipment.orderId, isReturn: shipment.isReturn } as const;
  return applyTrackingUpdate({ awb: shipment.awb, ...latest });
}

/** Admin override, e.g. for a hand-shipped parcel. */
export async function markDelivered(orderId: string, now = new Date()): Promise<boolean> {
  const { count } = await db.order.updateMany({
    where: { id: orderId, status: { in: ["SHIPPED", "OUT_FOR_DELIVERY"] } },
    data: { status: "DELIVERED", deliveredAt: now },
  });
  return count === 1;
}
