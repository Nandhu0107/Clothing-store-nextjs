// Return and exchange rules.

export const RETURN_REASONS = [
  "Size too small",
  "Size too large",
  "Not as described or pictured",
  "Damaged or defective",
  "Wrong item received",
  "Changed my mind",
] as const;

const DAY_MS = 24 * 60 * 60 * 1000;

export function returnDeadline(deliveredAt: Date, windowDays: number): Date {
  return new Date(deliveredAt.getTime() + windowDays * DAY_MS);
}

export function isReturnOpen(deliveredAt: Date | null, now: Date, windowDays: number): boolean {
  if (!deliveredAt || windowDays <= 0) return false;
  return now <= returnDeadline(deliveredAt, windowDays);
}

/**
 * What the customer paid for `units` of a line: the line total less its share
 * of the coupon, pro rata. Delivery charges are not refunded.
 */
export function refundForUnits(
  line: { lineTotalPaise: number; quantity: number; discountSharePaise: number },
  units: number,
): number {
  const paid = line.lineTotalPaise - line.discountSharePaise;
  if (units >= line.quantity) return paid;
  return Math.floor((paid * units) / line.quantity);
}
