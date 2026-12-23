import { describe, expect, it } from "vitest";
import { INDIAN_STATES } from "@/lib/india";
import { addressSchema } from "@/lib/validators/address";

const valid = {
  fullName: "Asha Verma",
  phone: "9876543210",
  line1: "12, MG Road",
  line2: "",
  landmark: "",
  city: "Bengaluru",
  state: "Karnataka",
  pincode: "560001",
};

describe("addressSchema", () => {
  it("accepts a normal address and turns empty optional lines into null", () => {
    const result = addressSchema.parse(valid);
    expect(result.line2).toBeNull();
    expect(result.landmark).toBeNull();
  });

  it("normalises Indian mobile numbers to 10 digits", () => {
    for (const phone of ["+91 98765 43210", "09876543210", "98765-43210", "+919876543210"]) {
      expect(addressSchema.parse({ ...valid, phone }).phone).toBe("9876543210");
    }
  });

  it("rejects numbers that aren't Indian mobiles", () => {
    for (const phone of ["5876543210", "98765432", "98765432101", "abcdefghij"]) {
      expect(addressSchema.safeParse({ ...valid, phone }).success).toBe(false);
    }
  });

  it("needs a 6-digit PIN code that doesn't start with 0", () => {
    expect(addressSchema.safeParse({ ...valid, pincode: "012345" }).success).toBe(false);
    expect(addressSchema.safeParse({ ...valid, pincode: "56001" }).success).toBe(false);
    expect(addressSchema.parse({ ...valid, pincode: " 560 001 " }).pincode).toBe("560001");
  });

  it("only accepts Indian states and union territories", () => {
    expect(INDIAN_STATES).toHaveLength(36);
    expect(addressSchema.safeParse({ ...valid, state: "Atlantis" }).success).toBe(false);
  });
});
