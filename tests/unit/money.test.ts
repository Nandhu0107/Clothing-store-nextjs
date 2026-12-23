import { describe, expect, it } from "vitest";
import { discountPercent, formatINR, rupeesToPaise } from "@/lib/money";

describe("formatINR", () => {
  it("formats whole rupees with Indian digit grouping", () => {
    expect(formatINR(129900)).toBe("₹1,299");
    expect(formatINR(1234567800)).toBe("₹1,23,45,678");
  });

  it("keeps paise when present", () => {
    expect(formatINR(129950)).toBe("₹1,299.5");
    expect(formatINR(5)).toBe("₹0.05");
  });

  it("rejects fractional paise", () => {
    expect(() => formatINR(12.5)).toThrow(TypeError);
  });
});

describe("rupeesToPaise", () => {
  it("converts strings and numbers", () => {
    expect(rupeesToPaise("1299")).toBe(129900);
    expect(rupeesToPaise(" 1299.50 ")).toBe(129950);
    expect(rupeesToPaise(0.1 + 0.2)).toBe(30);
  });

  it("rejects invalid or negative amounts", () => {
    expect(() => rupeesToPaise("abc")).toThrow(RangeError);
    expect(() => rupeesToPaise(-1)).toThrow(RangeError);
  });
});

describe("discountPercent", () => {
  it("rounds down to a whole percent", () => {
    expect(discountPercent(199900, 129900)).toBe(35);
    expect(discountPercent(99900, 59900)).toBe(40);
  });

  it("is zero when there is no discount", () => {
    expect(discountPercent(99900, 99900)).toBe(0);
    expect(discountPercent(99900, 109900)).toBe(0);
    expect(discountPercent(0, 100)).toBe(0);
  });
});
