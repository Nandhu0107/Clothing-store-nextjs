"use server";

import { refresh, updateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import type { FormState } from "@/lib/action-result";
import { formatINR } from "@/lib/money";
import { requireAdmin } from "@/lib/session";
import { businessSettingsSchema } from "@/lib/validators/business";
import { saveBusinessSettings } from "@/server/admin/settings";
import { cancelOrder } from "@/server/cancellations";
import { markDelivered, markPacked, refreshShipmentTracking, shipOrder } from "@/server/fulfilment";
import { sendOrderUpdate } from "@/server/order-emails";
import { getGateway } from "@/server/payments/gateway";
import { retryRefund } from "@/server/refunds";
import {
  approveReturn,
  markReturnReceived,
  refundReturn,
  rejectReturn,
  sendExchange,
} from "@/server/returns";
import { deleteReview, setReviewApproval } from "@/server/reviews";
import { REVIEWS_TAG } from "@/server/reviews-cache";
import { getShippingProvider } from "@/server/shipping/provider";

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();
const done = (message: string): FormState => {
  refresh();
  return { ok: true, message };
};
const fail = (message: string): FormState => ({ ok: false, message });

// ── Orders ────────────────────────────────────────────────────────────────

export async function packOrderAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  return (await markPacked(text(formData, "orderId"))) ? done("Marked as packed.") : fail("This order can't be packed now.");
}

export async function shipOrderAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const orderId = text(formData, "orderId");
  const provider = getShippingProvider();
  const result = await shipOrder(orderId, {
    provider,
    manual: provider
      ? undefined
      : {
          courierName: text(formData, "courierName"),
          awb: text(formData, "awb"),
          trackingUrl: text(formData, "trackingUrl") || null,
        },
  });
  if (!result.ok) return fail(result.error);
  after(() => sendOrderUpdate(orderId, "shipped"));
  return done(`Shipped. Invoice ${result.invoiceNumber}.`);
}

export async function refreshTrackingAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const provider = getShippingProvider();
  if (!provider) return fail("No courier service is set up; update the status by hand.");
  try {
    const result = await refreshShipmentTracking(text(formData, "shipmentId"), provider);
    if (result.matched && "orderStatus" in result && result.orderStatus === "DELIVERED") {
      const orderId = result.orderId;
      after(() => sendOrderUpdate(orderId, "delivered"));
    }
    return done("Tracking updated.");
  } catch (error) {
    return fail(`The courier didn't answer: ${error instanceof Error ? error.message : "unknown error"}`);
  }
}

export async function markDeliveredAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const orderId = text(formData, "orderId");
  if (!(await markDelivered(orderId))) return fail("Only shipped orders can be marked delivered.");
  after(() => sendOrderUpdate(orderId, "delivered"));
  return done("Marked as delivered.");
}

export async function adminCancelOrderAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const orderId = text(formData, "orderId");
  const result = await cancelOrder(orderId, { admin: true }, { gateway: getGateway(), reason: text(formData, "reason") || undefined });
  if (!result.ok) return fail(result.error);
  const note = result.refund
    ? `Refund of ${formatINR(result.refund.amountPaise)} ${result.refund.status === "PROCESSED" ? "processed" : "started"}.`
    : null;
  after(() => sendOrderUpdate(orderId, "cancelled", { details: note ? [note] : [] }));
  return done(note ? `Order cancelled. ${note}` : "Order cancelled.");
}

export async function retryRefundAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const result = await retryRefund(text(formData, "refundId"), getGateway());
  return result.ok ? done(`Refund ${result.status === "PROCESSED" ? "processed" : "sent"}.`) : fail(result.error);
}

// ── Returns ───────────────────────────────────────────────────────────────

const returnEmail = (formData: FormData, kind: "return-approved" | "return-rejected" | "refunded" | "exchange-sent", details: string[]) => {
  const orderId = text(formData, "orderId");
  const returnId = text(formData, "returnId");
  if (orderId) after(() => sendOrderUpdate(orderId, kind, { details, key: returnId }));
};

export async function approveReturnAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const result = await approveReturn(text(formData, "returnId"), { provider: getShippingProvider() });
  if (!result.ok) return fail(result.error);
  returnEmail(formData, "return-approved", [
    result.pickupBooked
      ? "A courier will pick the item up in the next few days. Please pack it with its tags."
      : "We'll be in touch about sending the item back. Please pack it with its tags.",
  ]);
  return done(result.pickupBooked ? "Approved. Pickup booked." : "Approved. Arrange the pickup with the courier.");
}

export async function rejectReturnAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const note = text(formData, "note");
  if (!note) return fail("Add a short reason for the customer.");
  if (!(await rejectReturn(text(formData, "returnId"), note))) return fail("This request isn't waiting for a decision.");
  returnEmail(formData, "return-rejected", [`We can't accept this return: ${note}`]);
  return done("Request declined.");
}

export async function receiveReturnAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const restock = formData.get("restock") === "on";
  return (await markReturnReceived(text(formData, "returnId"), { restock }))
    ? done(restock ? "Received and put back in stock." : "Received (not restocked).")
    : fail("This return can't be marked received now.");
}

export async function refundReturnAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const result = await refundReturn(text(formData, "returnId"), {
    gateway: getGateway(),
    manualReference: text(formData, "manualReference") || undefined,
  });
  if (!result.ok) return fail(result.error);
  returnEmail(formData, "refunded", [`Refund of ${formatINR(result.amountPaise)}. Banks take 5–7 working days to show it.`]);
  return done(`Refund of ${formatINR(result.amountPaise)} ${result.status === "PROCESSED" ? "done" : "started"}.`);
}

export async function sendExchangeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const result = await sendExchange(text(formData, "returnId"));
  if (!result.ok) return fail(result.error);
  returnEmail(formData, "exchange-sent", ["We're sending your new size. You'll get the tracking details when it ships."]);
  return done("Replacement order created. Ship it from Orders.");
}

// ── Reviews ───────────────────────────────────────────────────────────────

export async function moderateReviewAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = text(formData, "reviewId");
  const decision = text(formData, "decision");
  if (decision === "delete") await deleteReview(id);
  else await setReviewApproval(id, decision === "approve");
  updateTag(REVIEWS_TAG);
  return done(decision === "approve" ? "Approved." : decision === "delete" ? "Deleted." : "Hidden.");
}

// ── Business settings ─────────────────────────────────────────────────────

export async function saveBusinessSettingsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const fields = [
    "legalName", "gstin", "storeState", "address", "contactEmail", "contactPhone", "grievanceOfficer",
    "pickupPincode", "pickupLocation", "returnWindowDays", "parcelLengthCm", "parcelBreadthCm", "parcelHeightCm",
  ] as const;
  const parsed = businessSettingsSchema.safeParse(Object.fromEntries(fields.map((f) => [f, text(formData, f)])));
  if (!parsed.success) {
    return { ok: false, message: "Please fix the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  await saveBusinessSettings(parsed.data);
  return { ok: true, message: "Business details saved." };
}
