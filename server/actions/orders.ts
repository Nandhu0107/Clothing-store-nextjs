"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import type { FormState } from "@/lib/action-result";
import { formatINR } from "@/lib/money";
import { requireUser } from "@/lib/session";
import { cancelOrder } from "@/server/cancellations";
import { sendOrderUpdate } from "@/server/order-emails";
import { getGateway } from "@/server/payments/gateway";
import { requestReturn } from "@/server/returns";
import { submitReview } from "@/server/reviews";
import { checkDelivery } from "@/server/shipping/serviceability";

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();

export async function cancelMyOrder(_prev: FormState, formData: FormData): Promise<FormState> {
  const orderId = text(formData, "orderId");
  const user = await requireUser(`/account/orders/${orderId}`);
  const result = await cancelOrder(orderId, { userId: user.id }, { gateway: getGateway() });
  if (!result.ok) return { ok: false, message: result.error };
  const refundNote = result.refund
    ? `A refund of ${formatINR(result.refund.amountPaise)} has been started. Banks take 5–7 working days.`
    : null;
  after(() => sendOrderUpdate(orderId, "cancelled", { details: refundNote ? [refundNote] : [] }));
  refresh();
  return { ok: true, message: refundNote ? `Order cancelled. ${refundNote}` : "Order cancelled." };
}

export async function requestMyReturn(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser("/account/orders");
  const type = text(formData, "type") === "EXCHANGE" ? "EXCHANGE" : "RETURN";
  const result = await requestReturn(user.id, {
    orderItemId: text(formData, "orderItemId"),
    type,
    quantity: Number(text(formData, "quantity") || "1"),
    reason: text(formData, "reason"),
    details: text(formData, "details") || null,
    exchangeVariantId: type === "EXCHANGE" ? text(formData, "exchangeVariantId") || null : null,
  });
  if (!result.ok) return { ok: false, message: result.error };
  refresh();
  return { ok: true, message: "Request sent. We'll email you once it's reviewed." };
}

export async function submitMyReview(_prev: FormState, formData: FormData): Promise<FormState> {
  const productId = text(formData, "productId");
  const user = await requireUser(`/account/reviews/${productId}`);
  const result = await submitReview(user.id, productId, {
    rating: Number(text(formData, "rating")),
    title: text(formData, "title") || null,
    body: text(formData, "body") || null,
  });
  if (!result.ok) return { ok: false, message: result.error };
  refresh();
  return { ok: true, message: "Thank you! Your review will appear once it's checked." };
}

/** Product page "check delivery" box. Public: needs no account. */
export async function checkDeliveryAction(
  pincode: unknown,
): Promise<{ ok: boolean; message: string }> {
  const pin = typeof pincode === "string" ? pincode.replace(/\s/g, "") : "";
  if (!/^[1-9]\d{5}$/.test(pin)) return { ok: false, message: "Enter a 6-digit PIN code." };
  const result = await checkDelivery(pin);
  if (result.status === "no-service") return { ok: false, message: `Sorry, we don't deliver to ${pin} yet.` };
  if (result.status === "unknown") return { ok: true, message: `We deliver across India. Delivery usually takes 3–7 days.` };
  const days = result.estimatedDays;
  const when = days
    ? `Delivery by ${new Date(Date.now() + days * 24 * 60 * 60 * 1000).toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
        timeZone: "Asia/Kolkata",
      })}`
    : "Delivery available";
  return {
    ok: true,
    message: `${when} to ${pin}. ${result.codAvailable ? "Cash on delivery available." : "Pay online for this PIN code (no cash on delivery)."}`,
  };
}
