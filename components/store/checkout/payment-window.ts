"use client";

// Opens Razorpay Checkout (or the development test window) and reports how it
// ended. Razorpay keeps its window open after a failed attempt so the shopper
// can retry; we only hear "success" or "dismissed" from it.

export type PaymentSuccess = { paymentId: string; signature: string };

type RazorpayResponse = {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
};

type RazorpayInstance = {
  open(): void;
  on(event: "payment.failed", handler: (response: { error?: { description?: string } }) => void): void;
};

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

let scriptLoading: Promise<void> | null = null;

function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  scriptLoading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptLoading = null;
      script.remove();
      reject(new Error("Could not load Razorpay Checkout"));
    };
    document.body.appendChild(script);
  });
  return scriptLoading;
}

export async function openRazorpay(options: {
  keyId: string;
  gatewayOrderId: string;
  amountPaise: number;
  storeName: string;
  description: string;
  prefill: { name: string; email: string; contact: string };
  onAttemptFailed: (message: string) => void;
}): Promise<PaymentSuccess | null> {
  await loadRazorpay();
  return new Promise((resolve) => {
    const checkout = new window.Razorpay!({
      key: options.keyId,
      order_id: options.gatewayOrderId,
      amount: options.amountPaise,
      currency: "INR",
      name: options.storeName,
      description: options.description,
      prefill: options.prefill,
      theme: { color: "#111111" },
      // Close the window before the order's 30-minute payment window ends.
      timeout: 900,
      handler: (response: RazorpayResponse) =>
        resolve({ paymentId: response.razorpay_payment_id, signature: response.razorpay_signature }),
      modal: { ondismiss: () => resolve(null), confirm_close: true },
    });
    checkout.on("payment.failed", (response) =>
      options.onAttemptFailed(response.error?.description ?? "The payment failed."),
    );
    checkout.open();
  });
}
