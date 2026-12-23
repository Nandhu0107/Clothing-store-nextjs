"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { hmacSha256Hex } from "@/lib/payments/signature";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { getCheckoutQuote, placeOrder, type CheckoutQuote, type PlaceOrderResult } from "@/server/checkout";
import { getAddress } from "@/server/addresses";
import { sendOrderConfirmation } from "@/server/order-emails";
import { checkDelivery } from "@/server/shipping/serviceability";
import { getGateway } from "@/server/payments/gateway";
import { confirmCheckoutPayment, recordPaymentFailure, type ConfirmResult } from "@/server/payments";

// Arguments come from the browser: check their shape; the server functions
// check everything else.
const method = (v: unknown) => (v === "COD" ? "COD" : "PREPAID") as "COD" | "PREPAID";
const code = (v: unknown) => (typeof v === "string" ? v.slice(0, 40) : null);

export async function previewCheckout(input: {
  couponCode?: unknown;
  paymentMethod?: unknown;
}): Promise<CheckoutQuote> {
  const user = await requireUser("/checkout");
  return getCheckoutQuote(user.id, {
    paymentMethod: method(input.paymentMethod),
    couponCode: code(input.couponCode),
  });
}

export async function startCheckout(input: {
  addressId?: unknown;
  couponCode?: unknown;
  paymentMethod?: unknown;
  expectedTotalPaise?: unknown;
}): Promise<PlaceOrderResult> {
  const user = await requireUser("/checkout");
  if (typeof input.addressId !== "string" || !Number.isInteger(input.expectedTotalPaise)) {
    return { ok: false, error: "Choose a delivery address." };
  }
  const address = await getAddress(user.id, input.addressId);
  if (address) {
    const delivery = await checkDelivery(address.pincode);
    if (delivery.status === "no-service") {
      return { ok: false, error: `Sorry, we don't deliver to PIN code ${address.pincode} yet.` };
    }
    if (delivery.status === "ok" && !delivery.codAvailable && method(input.paymentMethod) === "COD") {
      return {
        ok: false,
        error: `Cash on delivery isn't available for PIN code ${address.pincode}. Please pay online.`,
      };
    }
  }
  const result = await placeOrder(user.id, {
    addressId: input.addressId,
    couponCode: code(input.couponCode),
    paymentMethod: method(input.paymentMethod),
    expectedTotalPaise: input.expectedTotalPaise as number,
  });
  if (result.ok && !result.payment) {
    const orderId = result.orderId;
    after(() => sendOrderConfirmation(orderId));
    refresh();
  }
  return result;
}

export async function confirmPayment(input: {
  gatewayOrderId?: unknown;
  paymentId?: unknown;
  signature?: unknown;
}): Promise<ConfirmResult> {
  const user = await requireUser("/checkout");
  const result = await confirmCheckoutPayment(user.id, {
    gatewayOrderId: input.gatewayOrderId,
    paymentId: input.paymentId,
    signature: input.signature,
  });
  if (result.ok) {
    if (result.newlyPaid) {
      const orderId = result.orderId;
      after(() => sendOrderConfirmation(orderId));
    }
    refresh();
  }
  return result;
}

/**
 * Development only (PAYMENT_GATEWAY=fake): plays Razorpay's part, signing a
 * successful payment or recording a failed one.
 */
export async function fakeGatewayPay(
  gatewayOrderId: unknown,
  outcome: unknown,
): Promise<{ ok: true; paymentId: string; signature: string } | { ok: false }> {
  const user = await requireUser("/checkout");
  const gateway = getGateway();
  if (gateway?.kind !== "fake" || typeof gatewayOrderId !== "string") return { ok: false };
  const payment = await db.payment.findUnique({
    where: { razorpayOrderId: gatewayOrderId },
    select: { order: { select: { userId: true } } },
  });
  if (payment?.order.userId !== user.id) return { ok: false };

  if (outcome !== "success") {
    await recordPaymentFailure(gatewayOrderId, {
      code: "BAD_REQUEST_ERROR",
      description: "Test payment failed",
    });
    return { ok: false };
  }
  const paymentId = `pay_fake_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;
  return {
    ok: true,
    paymentId,
    signature: hmacSha256Hex(gateway.secret, `${gatewayOrderId}|${paymentId}`),
  };
}
