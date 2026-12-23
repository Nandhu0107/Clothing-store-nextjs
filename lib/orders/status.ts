import type { OrderStatus, ReturnStatus } from "@/generated/prisma/enums";

/** Statuses an order can be cancelled from (before it ships). */
export const CANCELLABLE: readonly OrderStatus[] = ["PAID", "COD_CONFIRMED", "PACKED"];

export type Tone = "neutral" | "good" | "warn" | "bad";

export const ORDER_STATUS: Record<OrderStatus, { label: string; tone: Tone }> = {
  PENDING_PAYMENT: { label: "Awaiting payment", tone: "warn" },
  PAID: { label: "Confirmed", tone: "neutral" },
  COD_CONFIRMED: { label: "Confirmed (COD)", tone: "neutral" },
  PACKED: { label: "Packed", tone: "neutral" },
  SHIPPED: { label: "Shipped", tone: "neutral" },
  OUT_FOR_DELIVERY: { label: "Out for delivery", tone: "neutral" },
  DELIVERED: { label: "Delivered", tone: "good" },
  CANCELLED: { label: "Cancelled", tone: "bad" },
  PAYMENT_FAILED: { label: "Payment failed", tone: "bad" },
  EXPIRED: { label: "Cancelled (not paid)", tone: "bad" },
  RETURN_REQUESTED: { label: "Return requested", tone: "warn" },
  RETURNED: { label: "Returned", tone: "neutral" },
  REFUNDED: { label: "Refunded", tone: "neutral" },
};

export const RETURN_STATUS: Record<ReturnStatus, { label: string; tone: Tone }> = {
  REQUESTED: { label: "Return requested", tone: "warn" },
  APPROVED: { label: "Return approved", tone: "neutral" },
  REJECTED: { label: "Return declined", tone: "bad" },
  PICKED_UP: { label: "Picked up", tone: "neutral" },
  RECEIVED: { label: "Received by us", tone: "neutral" },
  REFUNDED: { label: "Refunded", tone: "good" },
  EXCHANGED: { label: "Exchange sent", tone: "good" },
  CLOSED: { label: "Closed", tone: "neutral" },
};

/** Progress steps shown on the order page, and how far along the order is. */
export const ORDER_STEPS = ["Confirmed", "Packed", "Shipped", "Out for delivery", "Delivered"] as const;

export function orderStep(status: OrderStatus): number {
  switch (status) {
    case "PAID":
    case "COD_CONFIRMED":
      return 0;
    case "PACKED":
      return 1;
    case "SHIPPED":
      return 2;
    case "OUT_FOR_DELIVERY":
      return 3;
    case "DELIVERED":
    case "RETURN_REQUESTED":
    case "RETURNED":
    case "REFUNDED":
      return 4;
    default:
      return -1;
  }
}
