import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CheckCircle2Icon, ClockIcon, XCircleIcon } from "lucide-react";
import { AddressText } from "@/components/store/address/address-text";
import type { AddressValues } from "@/components/store/address/address-form";
import { Button } from "@/components/ui/button";
import { formatINR } from "@/lib/money";
import { requireUser } from "@/lib/session";
import { getCustomerOrder, type CustomerOrder } from "@/server/orders";

export const metadata: Metadata = {
  title: "Your order",
  robots: { index: false },
};

export default function OrderPage({ params }: PageProps<"/order/[id]">) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-lg bg-muted" aria-busy />}>
        <OrderContent params={params} />
      </Suspense>
    </div>
  );
}

async function OrderContent({ params }: Pick<PageProps<"/order/[id]">, "params">) {
  const { id } = await params;
  const user = await requireUser(`/order/${id}`);
  const order = await getCustomerOrder(user.id, id);
  if (!order) notFound();

  return (
    <div className="flex flex-col gap-8">
      <StatusBanner order={order} />

      <section aria-labelledby="items-heading" className="rounded-lg border bg-card">
        <h2 id="items-heading" className="border-b px-5 py-3 font-semibold">
          Items
        </h2>
        <ul className="divide-y">
          {order.items.map((item) => (
            <li key={item.id} className="flex justify-between gap-4 px-5 py-3 text-sm">
              <div>
                <Link href={`/p/${item.productSlug}`} className="font-medium hover:underline">
                  {item.productName}
                </Link>
                <p className="text-muted-foreground">
                  {item.color} · {item.size} · Qty {item.quantity}
                </p>
              </div>
              <p className="tabular-nums">{formatINR(item.lineTotalPaise)}</p>
            </li>
          ))}
        </ul>
        <dl className="flex flex-col gap-2 border-t px-5 py-4 text-sm">
          <Row label="Items" value={formatINR(order.subtotalPaise)} />
          {order.discountPaise > 0 && (
            <Row label={`Coupon ${order.couponCode ?? ""}`.trim()} value={`−${formatINR(order.discountPaise)}`} />
          )}
          <Row label="Delivery" value={order.shippingPaise ? formatINR(order.shippingPaise) : "Free"} />
          {order.codFeePaise > 0 && <Row label="Cash on delivery fee" value={formatINR(order.codFeePaise)} />}
          <div className="flex justify-between border-t pt-3 text-base font-semibold">
            <dt>Total</dt>
            <dd className="tabular-nums">{formatINR(order.totalPaise)}</dd>
          </div>
        </dl>
      </section>

      <div className="grid gap-6 sm:grid-cols-2">
        <section aria-labelledby="delivery-heading">
          <h2 id="delivery-heading" className="mb-2 font-semibold">
            Delivering to
          </h2>
          <AddressText address={order.shippingAddress as AddressValues} />
        </section>
        <section aria-labelledby="payment-heading">
          <h2 id="payment-heading" className="mb-2 font-semibold">
            Payment
          </h2>
          <p className="text-sm">
            {order.paymentMethod === "COD"
              ? `Pay ${formatINR(order.totalPaise)} in cash on delivery`
              : order.status === "PENDING_PAYMENT"
                ? "Online payment not completed yet"
                : "Paid online"}
          </p>
        </section>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <Link href="/shop">Continue shopping</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href={`/account/orders/${order.id}`}>Track this order</Link>
        </Button>
      </div>
    </div>
  );
}

function StatusBanner({ order }: { order: CustomerOrder }) {
  const placed = order.placedAt ?? order.createdAt;
  const date = placed.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

  if (order.status === "PENDING_PAYMENT") {
    return (
      <Banner icon={<ClockIcon className="size-8 text-amber-600" aria-hidden />} title="Waiting for your payment">
        Order #{order.number}. If you paid, this page updates within a few minutes. Unpaid orders are
        cancelled after 30 minutes and your bag stays as it was.
      </Banner>
    );
  }
  if (order.status === "EXPIRED" || order.status === "CANCELLED") {
    const refundDue = order.payments[0]?.status === "CAPTURED";
    return (
      <Banner icon={<XCircleIcon className="size-8 text-destructive" aria-hidden />} title="This order was cancelled">
        Order #{order.number}.{" "}
        {refundDue
          ? "Your payment arrived after the order was cancelled. We'll refund it in full; banks take 5–7 working days."
          : "No payment was taken."}
      </Banner>
    );
  }
  return (
    <Banner icon={<CheckCircle2Icon className="size-8 text-emerald-600" aria-hidden />} title="Thank you for your order">
      Order #{order.number}, placed on {date}. We&apos;ve emailed a confirmation to {order.email} and
      will let you know when it ships.
    </Banner>
  );
}

function Banner({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4">
      {icon}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-muted-foreground">{children}</p>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
