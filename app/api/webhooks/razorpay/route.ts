import { after } from "next/server";
import { sendOrderConfirmation } from "@/server/order-emails";
import { handleRazorpayWebhook } from "@/server/payments";

// Razorpay → POST here (Dashboard › Webhooks; events payment.captured,
// payment.failed, order.paid). Authorised by the signature over the raw body.
export async function POST(request: Request) {
  const rawBody = await request.text();
  const result = await handleRazorpayWebhook(rawBody, {
    signature: request.headers.get("x-razorpay-signature"),
    eventId: request.headers.get("x-razorpay-event-id"),
  });
  if (result.newlyPaidOrderId) {
    const orderId = result.newlyPaidOrderId;
    after(() => sendOrderConfirmation(orderId));
  }
  return new Response(null, { status: result.status });
}
