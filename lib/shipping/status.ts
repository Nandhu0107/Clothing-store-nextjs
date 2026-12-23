import type { OrderStatus } from "@/generated/prisma/enums";

// Courier statuses (as Shiprocket reports them) reduced to what the order needs.

export type TrackingStage = "SHIPPED" | "OUT_FOR_DELIVERY" | "DELIVERED" | "RTO" | "CANCELLED" | null;

export function stageFromCourierStatus(status: string): TrackingStage {
  const s = status.trim().toUpperCase().replace(/[_-]+/g, " ");
  if (s.startsWith("RTO")) return "RTO";
  if (s === "DELIVERED") return "DELIVERED";
  if (s === "OUT FOR DELIVERY") return "OUT_FOR_DELIVERY";
  if (s === "CANCELED" || s === "CANCELLED") return "CANCELLED";
  if (
    s === "SHIPPED" ||
    s === "PICKED UP" ||
    s === "UNDELIVERED" ||
    s.includes("TRANSIT") ||
    s.startsWith("REACHED") ||
    s === "DELAYED" ||
    s === "MISROUTED"
  ) {
    return "SHIPPED";
  }
  // Booked but not yet with the courier (AWB assigned, pickup scheduled …).
  return null;
}

const FORWARD: OrderStatus[] = ["PAID", "COD_CONFIRMED", "PACKED", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"];

/** The order's new status for a tracking stage, or null when it shouldn't change. */
export function nextOrderStatus(current: OrderStatus, stage: TrackingStage): OrderStatus | null {
  if (stage !== "SHIPPED" && stage !== "OUT_FOR_DELIVERY" && stage !== "DELIVERED") return null;
  const from = FORWARD.indexOf(current);
  const to = FORWARD.indexOf(stage);
  return from >= 0 && to > from ? stage : null;
}
