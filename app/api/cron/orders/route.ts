import { secretsMatch } from "@/lib/secret-compare";
import {
  deleteStaleGuestCarts,
  expireStaleOrders,
  sendPendingConfirmationEmails,
  syncShipmentTracking,
} from "@/server/jobs";
import { getShippingProvider } from "@/server/shipping/provider";

// Run every 5–10 minutes by a scheduler, with the header
// `Authorization: Bearer <CRON_SECRET>` (Vercel Cron sends it automatically).
export async function GET(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const secret = process.env.CRON_SECRET ?? "";
  if (!secret || !secretsMatch(header, `Bearer ${secret}`)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const now = new Date();
  const expiredOrders = await expireStaleOrders(now);
  const emailsSent = await sendPendingConfirmationEmails(now);
  const guestBagsDeleted = await deleteStaleGuestCarts(now);
  const shipmentsTracked = await syncShipmentTracking(getShippingProvider(), now);
  return Response.json({ expiredOrders, emailsSent, guestBagsDeleted, shipmentsTracked });
}
