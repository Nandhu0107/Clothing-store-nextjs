import { describe, expect, it } from "vitest";
import type { CheckoutSettings } from "@/lib/checkout/pricing";
import { buildPolicy, POLICY_LINKS } from "@/lib/policies";
import type { BusinessSettings } from "@/lib/validators/business";

const business: BusinessSettings = {
  legalName: "Asha Apparel LLP",
  gstin: "29ABCDE1234F1Z5",
  storeState: "Karnataka",
  address: "12, MG Road, Bengaluru 560001",
  contactEmail: "care@asha.example",
  contactPhone: "+91 98765 43210",
  grievanceOfficer: "R. Iyer",
  pickupPincode: "560001",
  pickupLocation: "Primary",
  returnWindowDays: 10,
  parcelLengthCm: 30,
  parcelBreadthCm: 25,
  parcelHeightCm: 5,
};
const checkout: CheckoutSettings = {
  freeShippingThresholdPaise: 99900,
  flatShippingFeePaise: 9900,
  codEnabled: true,
  codMaxOrderPaise: 500000,
  codFeePaise: 4900,
};
const text = (slug: Parameters<typeof buildPolicy>[0], b = business, c = checkout) => {
  const p = buildPolicy(slug, b, c, "Asha");
  return [p.title, p.summary, ...p.sections.flatMap((s) => [s.heading, ...s.body])].join("\n");
};

describe("buildPolicy", () => {
  it("builds every linked policy", () => {
    for (const { slug, title } of POLICY_LINKS) expect(buildPolicy(slug, business, checkout, "Asha").title).toBe(title);
  });

  it("uses the return window, and says so when returns are off", () => {
    expect(text("returns")).toContain("within 10 days of delivery");
    const off = text("returns", { ...business, returnWindowDays: 0 });
    expect(off).toContain("Returns are currently not accepted.");
    expect(off).not.toContain("within 0 days");
  });

  it("names the grievance officer and contact details", () => {
    const contact = text("contact");
    expect(contact).toContain("R. Iyer");
    expect(contact).toContain("care@asha.example");
    expect(text("contact", { ...business, grievanceOfficer: "" })).toContain("(not set yet)");
  });

  it("quotes the delivery and cash-on-delivery charges", () => {
    const shipping = text("shipping");
    expect(shipping).toContain("₹999 or more");
    expect(shipping).toContain("costs ₹99");
    expect(shipping).toContain("with a fee of ₹49");
    expect(text("shipping", business, { ...checkout, codEnabled: false })).toContain("Cash on delivery isn't offered");
  });
});
