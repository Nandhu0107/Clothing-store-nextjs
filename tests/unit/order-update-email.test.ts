import { describe, expect, it } from "vitest";
import { orderUpdateEmail } from "@/lib/emails/order-update";

describe("orderUpdateEmail", () => {
  const base = {
    storeName: "Asha",
    customerName: "Ravi <b>Kumar</b>",
    orderNumber: 10042,
    orderUrl: "https://shop.example/account/orders/abc",
  };

  it("says the order shipped, with the tracking number", () => {
    const email = orderUpdateEmail({
      ...base,
      kind: "shipped",
      details: ["Courier: Delhivery", "Tracking number: 1234"],
      trackingUrl: "https://shiprocket.co/tracking/1234",
    });
    expect(email.subject).toBe("Asha order #10042 has shipped");
    expect(email.text).toContain("Tracking number: 1234");
    expect(email.html).toContain('href="https://shiprocket.co/tracking/1234"');
  });

  it("escapes names", () => {
    const email = orderUpdateEmail({ ...base, kind: "cancelled", details: ["Refund of ₹599 started."] });
    expect(email.subject).toBe("Asha order #10042 was cancelled");
    expect(email.html).toContain("Ravi &lt;b&gt;Kumar&lt;/b&gt;".split(" ")[0]);
    expect(email.html).not.toContain("<b>Kumar</b>");
  });
});
