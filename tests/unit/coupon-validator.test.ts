import { describe, expect, it } from "vitest";
import { couponInputSchema, checkoutSettingsSchema, toIstInput } from "@/lib/validators/coupon";

const base = {
  code: " welcome10 ",
  description: "",
  type: "PERCENT",
  value: "10",
  minOrder: "499",
  maxDiscount: "300",
  usageLimit: "",
  perUserLimit: "1",
  startsAt: "",
  endsAt: "",
  isActive: true,
};

describe("couponInputSchema", () => {
  it("normalises the code and converts rupees to paise", () => {
    expect(couponInputSchema.parse(base)).toEqual({
      code: "WELCOME10",
      description: null,
      type: "PERCENT",
      value: 10,
      minOrderPaise: 49900,
      maxDiscountPaise: 30000,
      usageLimit: null,
      perUserLimit: 1,
      startsAt: null,
      endsAt: null,
      isActive: true,
    });
  });

  it("stores a flat discount in paise", () => {
    expect(couponInputSchema.parse({ ...base, type: "FLAT", value: "150", maxDiscount: "" })).toMatchObject({
      value: 15000,
      maxDiscountPaise: null,
    });
  });

  it("keeps percentages between 1 and 90", () => {
    expect(couponInputSchema.safeParse({ ...base, value: "95" }).success).toBe(false);
    expect(couponInputSchema.safeParse({ ...base, value: "0" }).success).toBe(false);
  });

  it("allows letters, digits and hyphens in codes", () => {
    expect(couponInputSchema.safeParse({ ...base, code: "DIWALI 50" }).success).toBe(false);
    expect(couponInputSchema.safeParse({ ...base, code: "AB" }).success).toBe(false);
    expect(couponInputSchema.parse({ ...base, code: "new-year-25" }).code).toBe("NEW-YEAR-25");
  });

  it("reads dates as India time and needs the end after the start", () => {
    const parsed = couponInputSchema.parse({ ...base, startsAt: "2026-12-20T00:00", endsAt: "2026-12-31T23:59" });
    expect(parsed.startsAt?.toISOString()).toBe("2026-12-19T18:30:00.000Z");
    expect(toIstInput(parsed.startsAt)).toBe("2026-12-20T00:00");
    expect(
      couponInputSchema.safeParse({ ...base, startsAt: "2026-12-31T00:00", endsAt: "2026-12-20T00:00" }).success,
    ).toBe(false);
  });
});

describe("checkoutSettingsSchema", () => {
  it("converts rupee amounts to paise", () => {
    expect(
      checkoutSettingsSchema.parse({
        freeShippingThreshold: "999",
        flatShippingFee: "99",
        codEnabled: true,
        codMaxOrder: "5000",
        codFee: "0",
      }),
    ).toEqual({
      freeShippingThresholdPaise: 99900,
      flatShippingFeePaise: 9900,
      codEnabled: true,
      codMaxOrderPaise: 500000,
      codFeePaise: 0,
    });
  });

  it("rejects negative or missing amounts", () => {
    expect(
      checkoutSettingsSchema.safeParse({
        freeShippingThreshold: "-1",
        flatShippingFee: "",
        codEnabled: false,
        codMaxOrder: "5000",
        codFee: "0",
      }).success,
    ).toBe(false);
  });
});
