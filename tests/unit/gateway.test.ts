import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function load() {
  return import("@/server/payments/gateway");
}

describe("getGateway", () => {
  it("is not configured without keys", async () => {
    vi.stubEnv("PAYMENT_GATEWAY", "");
    vi.stubEnv("RAZORPAY_KEY_ID", "");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "");
    expect((await load()).getGateway()).toBeNull();
  });

  it("uses Razorpay when both keys are set", async () => {
    vi.stubEnv("PAYMENT_GATEWAY", "");
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_abc");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "secret");
    const gateway = (await load()).getGateway();
    expect(gateway?.kind).toBe("razorpay");
    expect(gateway?.keyId).toBe("rzp_test_abc");
  });

  it("offers the fake gateway outside production only", async () => {
    vi.stubEnv("PAYMENT_GATEWAY", "fake");
    vi.stubEnv("NODE_ENV", "development");
    const fake = (await load()).getGateway();
    expect(fake?.kind).toBe("fake");
    expect((await fake!.createOrder({ amountPaise: 100, receipt: "r", notes: {} })).id).toMatch(
      /^order_fake_/,
    );

    vi.resetModules();
    vi.stubEnv("NODE_ENV", "production");
    await expect((async () => (await load()).getGateway())()).rejects.toThrow(
      "PAYMENT_GATEWAY=fake is not allowed in production",
    );
  });
});
