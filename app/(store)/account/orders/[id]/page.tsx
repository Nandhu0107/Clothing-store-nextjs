import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CheckIcon, FileTextIcon } from "lucide-react";
import AccountLoading from "@/app/(store)/account/loading";
import { ActionButton } from "@/components/orders/action-button";
import { StatusBadge } from "@/components/orders/status-badge";
import { AddressText } from "@/components/store/address/address-text";
import type { AddressValues } from "@/components/store/address/address-form";
import { BackLink } from "@/components/store/orders/back-link";
import { ReturnRequestForm } from "@/components/store/orders/return-request-form";
import { Button } from "@/components/ui/button";
import { formatINR } from "@/lib/money";
import { CANCELLABLE, ORDER_STATUS, ORDER_STEPS, orderStep, RETURN_STATUS } from "@/lib/orders/status";
import { isReturnOpen, returnDeadline } from "@/lib/returns";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { cancelMyOrder } from "@/server/actions/orders";
import { getCustomerOrderDetail } from "@/server/orders";
import { getBusinessSettings } from "@/server/settings";
import type { TrackingEvent } from "@/server/shipping/provider";

export const metadata: Metadata = { title: "Order details", robots: { index: false } };

export default function OrderDetailPage({ params }: PageProps<"/account/orders/[id]">) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <OrderDetail params={params} />
    </Suspense>
  );
}

const date = (d: Date) =>
  d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

async function OrderDetail({ params }: Pick<PageProps<"/account/orders/[id]">, "params">) {
  const { id } = await params;
  const user = await requireUser(`/account/orders/${id}`);
  const [detail, business] = await Promise.all([getCustomerOrderDetail(user.id, id), getBusinessSettings()]);
  if (!detail) notFound();
  const { order, exchangeOptions, reviewedProductIds } = detail;
  const status = ORDER_STATUS[order.status];
  const step = orderStep(order.status);
  const shipment = order.shipments.filter((s) => !s.isReturn).at(-1);
  const events = ((shipment?.trackingEvents as TrackingEvent[] | null) ?? []).slice().reverse();
  const now = new Date();
  const returnsOpen = order.status === "DELIVERED" && isReturnOpen(order.deliveredAt, now, business.returnWindowDays);
  const deadline = order.deliveredAt ? date(returnDeadline(order.deliveredAt, business.returnWindowDays)) : "";

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <BackLink href="/account/orders" label="Your orders" />
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Order #{order.number}</h1>
          <StatusBadge {...status} />
        </div>
        <p className="text-muted-foreground">Placed on {date(order.placedAt ?? order.createdAt)}</p>
        {order.customerNote && <p className="text-sm">{order.customerNote}</p>}
      </div>

      {step >= 0 && (
        <ol className="grid grid-cols-5 gap-2 text-xs sm:text-sm" aria-label="Order progress">
          {ORDER_STEPS.map((label, index) => (
            <li key={label} className="flex flex-col gap-2" aria-current={index === step ? "step" : undefined}>
              <span className={cn("h-1.5 rounded-full", index <= step ? "bg-foreground" : "bg-muted")} />
              <span className={cn("flex items-center gap-1", index <= step ? "font-medium" : "text-muted-foreground")}>
                {index <= step && <CheckIcon className="size-3.5" aria-hidden />}
                {label}
              </span>
            </li>
          ))}
        </ol>
      )}

      {shipment && (
        <section aria-labelledby="tracking-heading" className="rounded-lg border bg-card p-5">
          <h2 id="tracking-heading" className="font-semibold">
            Tracking
          </h2>
          <p className="mt-2 text-sm">
            {shipment.courierName} · AWB {shipment.awb}
            {shipment.status ? ` · ${shipment.status}` : ""}
          </p>
          {shipment.trackingUrl && (
            <Button variant="link" className="h-auto px-0" asChild>
              <a href={shipment.trackingUrl} target="_blank" rel="noreferrer">
                Track on the courier&apos;s website
              </a>
            </Button>
          )}
          {events.length > 0 && (
            <ol className="mt-3 flex flex-col gap-2 border-l pl-4 text-sm">
              {events.slice(0, 8).map((e, i) => (
                <li key={`${e.at}-${i}`}>
                  <span className="font-medium">{e.status}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    · {e.at}
                    {e.location ? ` · ${e.location}` : ""}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      <section aria-labelledby="items-heading" className="rounded-lg border bg-card">
        <h2 id="items-heading" className="border-b px-5 py-3 font-semibold">
          Items
        </h2>
        <ul className="divide-y">
          {order.items.map((item) => {
            const latestReturn = item.returns[0];
            const openReturn = item.returns.find((r) => r.status !== "REJECTED");
            const reviewed = item.productId ? reviewedProductIds.includes(item.productId) : false;
            return (
              <li key={item.id} className="flex flex-wrap gap-4 px-5 py-4">
                <div className="flex-1">
                  <Link href={`/p/${item.productSlug}`} className="font-medium hover:underline">
                    {item.productName}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {item.color} · {item.size} · Qty {item.quantity}
                  </p>
                  {latestReturn && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                      <StatusBadge {...RETURN_STATUS[latestReturn.status]} />
                      <span className="text-muted-foreground">
                        {latestReturn.type === "EXCHANGE" ? "Exchange" : "Return"} of {latestReturn.quantity}
                        {latestReturn.refundAmountPaise ? ` · ${formatINR(latestReturn.refundAmountPaise)} refunded` : ""}
                        {latestReturn.status === "REJECTED" && latestReturn.adminNote ? ` · ${latestReturn.adminNote}` : ""}
                      </span>
                    </div>
                  )}
                </div>
                <div className="flex flex-col items-end gap-2">
                  <p className="tabular-nums">{formatINR(item.lineTotalPaise)}</p>
                  {returnsOpen && !openReturn && item.unitPricePaise > 0 && (
                    <ReturnRequestForm item={item} options={exchangeOptions[item.id] ?? []} deadline={deadline} />
                  )}
                  {order.status === "DELIVERED" && item.productId && (
                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/account/reviews/${item.productId}`}>
                        {reviewed ? "Edit your review" : "Write a review"}
                      </Link>
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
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

      {order.refunds.length > 0 && (
        <section aria-labelledby="refunds-heading">
          <h2 id="refunds-heading" className="mb-2 font-semibold">
            Refunds
          </h2>
          <ul className="flex flex-col gap-1 text-sm">
            {order.refunds.map((r) => (
              <li key={r.id}>
                {formatINR(r.amountPaise)} ·{" "}
                {r.status === "PROCESSED"
                  ? r.manualReference
                    ? `sent (ref. ${r.manualReference})`
                    : "processed: banks take 5–7 working days to show it"
                  : r.status === "FAILED"
                    ? "failed: we'll contact you"
                    : "in progress"}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-6 sm:grid-cols-2">
        <section aria-labelledby="address-heading">
          <h2 id="address-heading" className="mb-2 font-semibold">
            Delivering to
          </h2>
          <AddressText address={order.shippingAddress as AddressValues} />
        </section>
        <section aria-labelledby="payment-heading">
          <h2 id="payment-heading" className="mb-2 font-semibold">
            Payment
          </h2>
          <p className="text-sm">
            {order.totalPaise === 0
              ? "No charge"
              : order.paymentMethod === "COD"
                ? `Cash on delivery: ${formatINR(order.totalPaise)}`
                : "Paid online"}
          </p>
        </section>
      </div>

      <div className="flex flex-wrap items-start gap-3">
        {order.invoiceNumber && (
          <Button variant="outline" asChild>
            <Link href={`/account/orders/${order.id}/invoice`}>
              <FileTextIcon />
              Tax invoice
            </Link>
          </Button>
        )}
        {CANCELLABLE.includes(order.status) && (
          <ActionButton
            action={cancelMyOrder}
            fields={{ orderId: order.id }}
            label="Cancel order"
            pendingLabel="Cancelling…"
            variant="outline"
            confirm={`Cancel order #${order.number}?${order.paymentMethod === "PREPAID" ? " Your payment will be refunded." : ""}`}
          />
        )}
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
