import type { TrackingEvent } from "@/server/shipping/provider";

type Json = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");

/** Reads a Shiprocket tracking webhook body; null when it can't be used. */
export function parseCourierWebhook(
  body: unknown,
): { awb: string; status: string; events: TrackingEvent[] } | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Json;
  const awb = str(b.awb);
  const status = str(b.current_status) || str(b.shipment_status);
  if (!awb || !status) return null;
  const scans = Array.isArray(b.scans) ? (b.scans as Json[]) : [];
  return {
    awb,
    status,
    events: scans
      .map((s) => ({
        at: str(s.date),
        status: str(s["sr-status-label"]) || str(s.status),
        location: str(s.location) || null,
        activity: str(s.activity) || null,
      }))
      .filter((e) => e.at && e.status),
  };
}
