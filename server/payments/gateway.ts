import "server-only";
import { randomBytes } from "node:crypto";

// Online payment provider. Razorpay in real use; a fake one (PAYMENT_GATEWAY=fake)
// lets the whole checkout run in development and tests without keys. The fake
// one signs payments exactly like Razorpay, so verification is the same code.

export type Gateway = {
  kind: "razorpay" | "fake";
  /** Public key for the browser checkout. */
  keyId: string;
  /** Key secret: signs and verifies payment results. Server only. */
  secret: string;
  createOrder(input: {
    amountPaise: number;
    receipt: string;
    notes: Record<string, string>;
  }): Promise<{ id: string }>;
  /** Refunds part or all of a captured payment. */
  refund(input: {
    paymentId: string;
    amountPaise: number;
    receipt: string;
    notes: Record<string, string>;
  }): Promise<{ id: string; status: "processed" | "pending" | "failed" }>;
};

const FAKE_SECRET = "fake-gateway-secret-for-development-only";

const fakeGateway: Gateway = {
  kind: "fake",
  keyId: "fake_key",
  secret: FAKE_SECRET,
  async createOrder() {
    return { id: `order_fake_${randomBytes(9).toString("hex")}` };
  },
  async refund() {
    return { id: `rfnd_fake_${randomBytes(7).toString("hex")}`, status: "processed" };
  },
};

function razorpayGateway(keyId: string, secret: string): Gateway {
  const auth = `Basic ${Buffer.from(`${keyId}:${secret}`).toString("base64")}`;
  return {
    kind: "razorpay",
    keyId,
    secret,
    async createOrder({ amountPaise, receipt, notes }) {
      const response = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          Authorization: auth,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt, notes }),
        signal: AbortSignal.timeout(15_000),
      });
      const body = (await response.json().catch(() => null)) as {
        id?: string;
        error?: { description?: string };
      } | null;
      if (!response.ok || !body?.id) {
        throw new Error(
          `Razorpay order failed (${response.status}): ${body?.error?.description ?? "no details"}`,
        );
      }
      return { id: body.id };
    },
    async refund({ paymentId, amountPaise, receipt, notes }) {
      const response = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`,
        {
          method: "POST",
          headers: { Authorization: auth, "Content-Type": "application/json" },
          body: JSON.stringify({ amount: amountPaise, speed: "normal", receipt, notes }),
          signal: AbortSignal.timeout(15_000),
        },
      );
      const body = (await response.json().catch(() => null)) as {
        id?: string;
        status?: string;
        error?: { description?: string };
      } | null;
      if (!response.ok || !body?.id) {
        throw new Error(
          `Razorpay refund failed (${response.status}): ${body?.error?.description ?? "no details"}`,
        );
      }
      const status = body.status === "processed" || body.status === "failed" ? body.status : "pending";
      return { id: body.id, status };
    },
  };
}

/** The configured gateway, or null when online payment isn't set up. */
export function getGateway(): Gateway | null {
  if (process.env.PAYMENT_GATEWAY === "fake") {
    if (process.env.NODE_ENV === "production") {
      throw new Error("PAYMENT_GATEWAY=fake is not allowed in production");
    }
    return fakeGateway;
  }
  const keyId = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  return keyId && secret ? razorpayGateway(keyId, secret) : null;
}
