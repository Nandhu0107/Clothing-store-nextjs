import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CheckoutView } from "@/components/store/checkout/checkout-view";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/session";
import { listAddresses } from "@/server/addresses";
import { getCheckoutQuote } from "@/server/checkout";

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false },
};

export default function CheckoutPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Checkout</h1>
      <Suspense fallback={<CheckoutSkeleton />}>
        <CheckoutContent />
      </Suspense>
    </div>
  );
}

async function CheckoutContent() {
  const user = await requireUser("/checkout");
  const [addresses, prepaidQuote] = await Promise.all([
    listAddresses(user.id),
    getCheckoutQuote(user.id, { paymentMethod: "PREPAID" }),
  ]);

  if (prepaidQuote.cart.lines.length === 0) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-lg border bg-card p-8">
        <p className="text-lg font-medium">Your bag is empty</p>
        <Button asChild>
          <Link href="/shop">Start shopping</Link>
        </Button>
      </div>
    );
  }

  // Online payment first when it's set up, else cash on delivery.
  const initialMethod = prepaidQuote.onlinePayment || !prepaidQuote.cod.ok ? "PREPAID" : "COD";
  const initialQuote =
    initialMethod === "COD"
      ? await getCheckoutQuote(user.id, { paymentMethod: "COD" })
      : prepaidQuote;

  return (
    <CheckoutView
      addresses={addresses}
      initialQuote={initialQuote}
      initialMethod={initialMethod}
      customer={{ name: user.name, email: user.email }}
    />
  );
}

function CheckoutSkeleton() {
  return (
    <div className="grid animate-pulse gap-8 lg:grid-cols-[1fr_24rem]" aria-busy>
      <div className="flex flex-col gap-4">
        <div className="h-32 rounded-lg bg-muted" />
        <div className="h-40 rounded-lg bg-muted" />
      </div>
      <div className="h-80 rounded-lg bg-muted" />
      <span className="sr-only">Loading checkout…</span>
    </div>
  );
}
