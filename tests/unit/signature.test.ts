import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  hmacSha256Hex,
  verifyPaymentSignature,
  verifyWebhookSignature,
} from "@/lib/payments/signature";

describe("Razorpay signatures", () => {
  // Example from the Razorpay Node SDK documentation.
  const body = '{"a":1,"b":2,"c":{"d":3}}';
  const documented = "2fe04e22977002e6c7cb553adab8b460cb9e2a4970d5953cb27a8472752e3bbc";

  it("matches Razorpay's documented webhook example", () => {
    expect(hmacSha256Hex("123456", body)).toBe(documented);
    expect(verifyWebhookSignature(body, documented, "123456")).toBe(true);
  });

  it("rejects a webhook body that was changed or signed with another secret", () => {
    expect(verifyWebhookSignature(body.replace("1", "9"), documented, "123456")).toBe(false);
    expect(verifyWebhookSignature(body, documented, "654321")).toBe(false);
  });

  it("checks payment signatures over order_id|payment_id", () => {
    const signature = createHmac("sha256", "key_secret").update("order_A|pay_B").digest("hex");
    expect(
      verifyPaymentSignature({ orderId: "order_A", paymentId: "pay_B", signature }, "key_secret"),
    ).toBe(true);
    expect(
      verifyPaymentSignature({ orderId: "order_A", paymentId: "pay_C", signature }, "key_secret"),
    ).toBe(false);
  });

  it("returns false, without throwing, for malformed signatures", () => {
    for (const bad of ["", "abc", "zz".repeat(32), documented.slice(0, 63), `${documented}00`]) {
      expect(verifyWebhookSignature(body, bad, "123456")).toBe(false);
    }
    expect(verifyWebhookSignature(body, documented, "")).toBe(false);
  });
});
