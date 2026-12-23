import { describe, expect, it } from "vitest";
import { businessSettingsSchema } from "@/lib/validators/business";

const base = {
  legalName: "Asha Clothing Private Limited",
  gstin: " 29abcde1234f1z5 ",
  storeState: "Karnataka",
  address: "12, MG Road, Bengaluru 560001",
  contactEmail: "help@example.in",
  contactPhone: "080 4000 1234",
  grievanceOfficer: "Asha Verma",
  pickupPincode: "560001",
  pickupLocation: "Primary",
  returnWindowDays: "7",
  parcelLengthCm: "30",
  parcelBreadthCm: "25",
  parcelHeightCm: "5",
};

describe("businessSettingsSchema", () => {
  it("normalises the GSTIN and converts numbers", () => {
    const parsed = businessSettingsSchema.parse(base);
    expect(parsed.gstin).toBe("29ABCDE1234F1Z5");
    expect(parsed.returnWindowDays).toBe(7);
    expect(parsed.parcelHeightCm).toBe(5);
  });

  it("allows no GSTIN", () => {
    expect(businessSettingsSchema.parse({ ...base, gstin: "" }).gstin).toBeNull();
  });

  it("needs the GSTIN to belong to the store's state", () => {
    const result = businessSettingsSchema.safeParse({ ...base, storeState: "Kerala" });
    expect(result.success).toBe(false);
  });

  it("rejects a malformed GSTIN, PIN or return window", () => {
    expect(businessSettingsSchema.safeParse({ ...base, gstin: "29ABCDE1234F1X5" }).success).toBe(false);
    expect(businessSettingsSchema.safeParse({ ...base, pickupPincode: "056001" }).success).toBe(false);
    expect(businessSettingsSchema.safeParse({ ...base, returnWindowDays: "45" }).success).toBe(false);
  });
});
