import { describe, expect, it } from "vitest";
import { nextOrderStatus, stageFromCourierStatus } from "@/lib/shipping/status";

describe("stageFromCourierStatus", () => {
  it.each([
    ["Delivered", "DELIVERED"],
    ["OUT FOR DELIVERY", "OUT_FOR_DELIVERY"],
    ["In Transit", "SHIPPED"],
    ["PICKED UP", "SHIPPED"],
    ["Reached at Destination Hub", "SHIPPED"],
    ["UNDELIVERED", "SHIPPED"],
    ["RTO INITIATED", "RTO"],
    ["RTO Delivered", "RTO"],
    ["Canceled", "CANCELLED"],
    ["Pickup Scheduled", null],
    ["AWB Assigned", null],
  ])("%s → %s", (status, stage) => {
    expect(stageFromCourierStatus(status)).toBe(stage);
  });
});

describe("nextOrderStatus", () => {
  it("moves forward only", () => {
    expect(nextOrderStatus("SHIPPED", "DELIVERED")).toBe("DELIVERED");
    expect(nextOrderStatus("PACKED", "SHIPPED")).toBe("SHIPPED");
    expect(nextOrderStatus("SHIPPED", "OUT_FOR_DELIVERY")).toBe("OUT_FOR_DELIVERY");
    expect(nextOrderStatus("DELIVERED", "SHIPPED")).toBeNull();
    expect(nextOrderStatus("OUT_FOR_DELIVERY", "OUT_FOR_DELIVERY")).toBeNull();
  });

  it("leaves cancelled orders and returns to the admin", () => {
    expect(nextOrderStatus("CANCELLED", "DELIVERED")).toBeNull();
    expect(nextOrderStatus("SHIPPED", "RTO")).toBeNull();
    expect(nextOrderStatus("SHIPPED", null)).toBeNull();
  });
});
