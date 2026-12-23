import { after } from "next/server";
import { secretsMatch } from "@/lib/secret-compare";
import { parseCourierWebhook } from "@/lib/shipping/webhook";
import { applyTrackingUpdate } from "@/server/fulfilment";
import { sendOrderUpdate } from "@/server/order-emails";

// Shiprocket tracking webhook. Shiprocket refuses webhook URLs that contain
// "shiprocket", "kartrocket", "sr" or "kr", hence /api/webhooks/courier.
// Set its token to SHIPROCKET_WEBHOOK_TOKEN; it arrives as the x-api-key header.
export async function POST(request: Request) {
  const token = process.env.SHIPROCKET_WEBHOOK_TOKEN ?? "";
  if (!token) {
    console.error("SHIPROCKET_WEBHOOK_TOKEN is not set; courier webhook refused");
    return Response.json({ error: "Not configured" }, { status: 503 });
  }
  if (!secretsMatch(request.headers.get("x-api-key") ?? "", token)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const update = parseCourierWebhook(await request.json().catch(() => null));
  // Always 200 for a signed request, so the courier doesn't keep retrying
  // updates for parcels this store doesn't know.
  if (!update) return Response.json({ ok: true });
  const result = await applyTrackingUpdate(update);
  if (result.matched && result.orderStatus === "DELIVERED") {
    const orderId = result.orderId;
    after(() => sendOrderUpdate(orderId, "delivered"));
  }
  return Response.json({ ok: true });
}
