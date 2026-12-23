import { createHmac, timingSafeEqual } from "node:crypto";

// Razorpay signs with HMAC-SHA256, hex encoded:
// - Checkout success: key = key secret, message = `${order_id}|${payment_id}`
// - Webhooks: key = webhook secret, message = the raw request body

export function hmacSha256Hex(secret: string, message: string): string {
  return createHmac("sha256", secret).update(message, "utf8").digest("hex");
}

/** Constant-time comparison; malformed input is simply "not equal". */
function matches(expectedHex: string, givenHex: string): boolean {
  if (!/^[0-9a-f]{64}$/i.test(givenHex)) return false;
  return timingSafeEqual(Buffer.from(expectedHex, "hex"), Buffer.from(givenHex, "hex"));
}

export function verifyPaymentSignature(
  payment: { orderId: string; paymentId: string; signature: string },
  keySecret: string,
): boolean {
  if (!keySecret) return false;
  return matches(
    hmacSha256Hex(keySecret, `${payment.orderId}|${payment.paymentId}`),
    payment.signature,
  );
}

export function verifyWebhookSignature(
  rawBody: string,
  signature: string,
  webhookSecret: string,
): boolean {
  if (!webhookSecret) return false;
  return matches(hmacSha256Hex(webhookSecret, rawBody), signature);
}
