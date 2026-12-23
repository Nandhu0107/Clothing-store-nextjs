import { describe, expect, it } from "vitest";
import { parseCourierWebhook } from "@/lib/shipping/webhook";

describe("parseCourierWebhook", () => {
  it("reads Shiprocket's tracking update", () => {
    expect(
      parseCourierWebhook({
        awb: 19041424751540,
        current_status: "OUT FOR DELIVERY",
        shipment_status: "OUT FOR DELIVERY",
        scans: [
          { date: "2026-12-16 08:10:00", status: "X-DDO", activity: "Out for delivery", location: "Bengaluru", "sr-status-label": "OUT FOR DELIVERY" },
        ],
      }),
    ).toEqual({
      awb: "19041424751540",
      status: "OUT FOR DELIVERY",
      events: [{ at: "2026-12-16 08:10:00", status: "OUT FOR DELIVERY", location: "Bengaluru", activity: "Out for delivery" }],
    });
  });

  it("returns null without an AWB or status", () => {
    expect(parseCourierWebhook({ current_status: "DELIVERED" })).toBeNull();
    expect(parseCourierWebhook({ awb: "123" })).toBeNull();
    expect(parseCourierWebhook("nonsense")).toBeNull();
  });
});
