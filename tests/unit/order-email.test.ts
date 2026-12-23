import { describe, expect, it } from "vitest";
import { orderConfirmationEmail, type OrderEmailData } from "@/lib/emails/order-confirmation";

const order: OrderEmailData = {
  number: 10042,
  customerName: "<script>alert(1)</script> Verma",
  paymentMethod: "PREPAID",
  items: [
    { productName: "Classic Tee", size: "M", color: "Black", quantity: 2, lineTotalPaise: 119800 },
  ],
  subtotalPaise: 119800,
  discountPaise: 11980,
  shippingPaise: 0,
  codFeePaise: 0,
  totalPaise: 107820,
  shippingAddress: {
    fullName: "Asha & Co",
    phone: "9876543210",
    line1: "12, MG Road",
    line2: null,
    landmark: null,
    city: "Bengaluru",
    state: "Karnataka",
    pincode: "560001",
  },
  orderUrl: "https://shop.example/order/abc",
  storeName: "Your Store",
};

describe("orderConfirmationEmail", () => {
  it("names the order in the subject", () => {
    expect(orderConfirmationEmail(order).subject).toBe("Your Store order #10042 is confirmed");
  });

  it("lists items and totals in rupees", () => {
    const { html, text } = orderConfirmationEmail(order);
    for (const part of [html, text]) {
      expect(part).toContain("Classic Tee");
      expect(part).toContain("₹1,198");
      expect(part).toContain("−₹119.8");
      expect(part).toContain("₹1,078.2");
      expect(part).toContain("https://shop.example/order/abc");
    }
    expect(text).toContain("Paid online");
  });

  it("escapes names and addresses in the HTML", () => {
    const { html } = orderConfirmationEmail(order);
    expect(html).not.toContain("<script>");
    expect(html).toContain("Hi &lt;script&gt;alert(1)&lt;/script&gt;,");
    expect(html).toContain("Asha &amp; Co");
  });

  it("tells COD shoppers how much cash to keep ready", () => {
    const { html, text } = orderConfirmationEmail({ ...order, paymentMethod: "COD" });
    expect(text).toContain("Pay ₹1,078.2 in cash on delivery");
    expect(html).toContain("Pay ₹1,078.2 in cash on delivery");
  });
});
