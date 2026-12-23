// All money in the app is stored as whole paise (₹1 = 100 paise) so totals
// never suffer from floating-point rounding. Convert only for display/input.

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** 129900 → "₹1,299" ; 129950 → "₹1,299.5" */
export function formatINR(paise: number): string {
  if (!Number.isInteger(paise)) {
    throw new TypeError(`Expected whole paise, got ${paise}`);
  }
  return inrFormatter.format(paise / 100);
}

/** "1299.50" or 1299.5 → 129950. Throws on invalid or negative input. */
export function rupeesToPaise(rupees: string | number): number {
  const value = typeof rupees === "number" ? rupees : Number(rupees.trim());
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`Invalid rupee amount: ${rupees}`);
  }
  return Math.round(value * 100);
}

/** Whole-number percent off MRP, e.g. MRP ₹1,999 / price ₹1,299 → 35. */
export function discountPercent(mrpPaise: number, pricePaise: number): number {
  if (mrpPaise <= 0 || pricePaise >= mrpPaise) return 0;
  return Math.floor(((mrpPaise - pricePaise) / mrpPaise) * 100);
}
