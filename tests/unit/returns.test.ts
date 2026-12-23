import { describe, expect, it } from "vitest";
import { isReturnOpen, refundForUnits, returnDeadline } from "@/lib/returns";

describe("return window", () => {
  const delivered = new Date("2026-12-01T10:00:00Z");
  it("is open for the set number of days after delivery", () => {
    expect(returnDeadline(delivered, 7).toISOString()).toBe("2026-12-08T10:00:00.000Z");
    expect(isReturnOpen(delivered, new Date("2026-12-08T09:59:00Z"), 7)).toBe(true);
    expect(isReturnOpen(delivered, new Date("2026-12-08T10:01:00Z"), 7)).toBe(false);
  });
  it("is closed when returns are off or the order wasn't delivered", () => {
    expect(isReturnOpen(delivered, delivered, 0)).toBe(false);
    expect(isReturnOpen(null, delivered, 7)).toBe(false);
  });
});

describe("refundForUnits", () => {
  it("refunds what was paid: the line less its coupon share", () => {
    expect(refundForUnits({ lineTotalPaise: 200000, quantity: 2, discountSharePaise: 20001 }, 2)).toBe(179999);
    expect(refundForUnits({ lineTotalPaise: 200000, quantity: 2, discountSharePaise: 20001 }, 1)).toBe(89999);
    expect(refundForUnits({ lineTotalPaise: 59900, quantity: 1, discountSharePaise: 0 }, 1)).toBe(59900);
  });
});
