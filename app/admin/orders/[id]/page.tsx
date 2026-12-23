import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FileTextIcon } from "lucide-react";
import AdminLoading from "@/app/admin/loading";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ActionButton } from "@/components/orders/action-button";
import { StatusBadge } from "@/components/orders/status-badge";
import { AddressText } from "@/components/store/address/address-text";
import type { AddressValues } from "@/components/store/address/address-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatINR } from "@/lib/money";
import { CANCELLABLE, ORDER_STATUS, RETURN_STATUS } from "@/lib/orders/status";
import { requireAdmin } from "@/lib/session";
import {
  adminCancelOrderAction,
  markDeliveredAction,
  packOrderAction,
  refreshTrackingAction,
  retryRefundAction,
  shipOrderAction,
} from "@/server/actions/admin/orders";
import { getOrderForAdmin } from "@/server/admin/orders";
import { getShippingProvider } from "@/server/shipping/provider";
import type { TrackingEvent } from "@/server/shipping/provider";

export const metadata: Metadata = { title: "Order" };

export default function AdminOrderPage(props: PageProps<"/admin/orders/[id]">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <OrderContent {...props} />
    </Suspense>
  );
}

const when = (d: Date | null) =>
  d ? d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "—";

async function OrderContent({ params }: PageProps<"/admin/orders/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const order = await getOrderForAdmin(id);
  if (!order) notFound();
  const provider = getShippingProvider();
  const status = ORDER_STATUS[order.status];
  const forward = order.shipments.filter((s) => !s.isReturn);
  const canShip = CANCELLABLE.includes(order.status);
  const fields = { orderId: order.id };

  return (
    <div className="flex max-w-5xl flex-col gap-8">
      <AdminPageHeader
        title={`Order #${order.number}`}
        description={`Placed ${when(order.placedAt ?? order.createdAt)} · ${order.paymentMethod === "COD" ? "Cash on delivery" : order.totalPaise === 0 ? "Exchange (no charge)" : "Paid online"}`}
        back={{ href: "/admin/orders", label: "Orders" }}
        actions={<StatusBadge {...status} />}
      />
      {order.customerNote && <p className="rounded-md bg-muted px-4 py-3 text-sm">{order.customerNote}</p>}

      {/* ── Next step ── */}
      <section aria-labelledby="actions-heading" className="flex flex-col gap-4 rounded-lg border bg-card p-5">
        <h2 id="actions-heading" className="font-semibold">
          Next step
        </h2>
        <div className="flex flex-wrap items-start gap-3">
          {(order.status === "PAID" || order.status === "COD_CONFIRMED") && (
            <ActionButton action={packOrderAction} fields={fields} label="Mark as packed" variant="outline" />
          )}
          {canShip &&
            (provider ? (
              <ActionButton
                action={shipOrderAction}
                fields={fields}
                label={provider.kind === "fake" ? "Ship (test courier)" : "Book Shiprocket courier"}
                pendingLabel="Booking…"
              />
            ) : (
              <ActionButton action={shipOrderAction} fields={fields} label="Mark as shipped" pendingLabel="Saving…" className="w-full max-w-md">
                <p className="text-sm text-muted-foreground">No courier service is set up, so enter the details by hand.</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="courierName">Courier</Label>
                    <Input id="courierName" name="courierName" required />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="awb">AWB / tracking number</Label>
                    <Input id="awb" name="awb" required />
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="trackingUrl">Tracking link (optional)</Label>
                  <Input id="trackingUrl" name="trackingUrl" type="url" />
                </div>
              </ActionButton>
            ))}
          {(order.status === "SHIPPED" || order.status === "OUT_FOR_DELIVERY") && (
            <ActionButton
              action={markDeliveredAction}
              fields={fields}
              label="Mark as delivered"
              variant="outline"
              confirm="Mark this order as delivered? The return window starts now."
            />
          )}
          {canShip && (
            <ActionButton
              action={adminCancelOrderAction}
              fields={fields}
              label="Cancel order"
              variant="destructive"
              confirm={`Cancel order #${order.number}?${order.paymentMethod === "PREPAID" && order.totalPaise > 0 ? " The payment will be refunded in full." : ""}`}
            />
          )}
          {order.invoiceNumber && (
            <Button variant="outline" asChild>
              <Link href={`/admin/orders/${order.id}/invoice`}>
                <FileTextIcon />
                Invoice {order.invoiceNumber}
              </Link>
            </Button>
          )}
        </div>
        {!canShip && !["SHIPPED", "OUT_FOR_DELIVERY"].includes(order.status) && (
          <p className="text-sm text-muted-foreground">Nothing to do for this order right now.</p>
        )}
      </section>

      {/* ── Shipments ── */}
      {order.shipments.length > 0 && (
        <section aria-labelledby="shipments-heading" className="flex flex-col gap-3">
          <h2 id="shipments-heading" className="font-semibold">
            Shipments
          </h2>
          {order.shipments.map((s) => {
            const events = ((s.trackingEvents as TrackingEvent[] | null) ?? []).slice().reverse();
            return (
              <div key={s.id} className="flex flex-col gap-2 rounded-lg border bg-card p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">
                    {s.isReturn ? "Return pickup" : "Delivery"} · {s.courierName} · AWB {s.awb}
                  </p>
                  <p
                    data-testid="shipment-status"
                    className={s.status?.toUpperCase().startsWith("RTO") ? "font-semibold text-destructive" : "text-muted-foreground"}
                  >
                    {s.status ?? "—"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {s.labelUrl && (
                    <Button variant="outline" size="sm" asChild>
                      <a href={s.labelUrl} target="_blank" rel="noreferrer">
                        Shipping label
                      </a>
                    </Button>
                  )}
                  {s.trackingUrl && (
                    <Button variant="outline" size="sm" asChild>
                      <a href={s.trackingUrl} target="_blank" rel="noreferrer">
                        Courier tracking
                      </a>
                    </Button>
                  )}
                  {provider && s.awb && !s.deliveredAt && (
                    <ActionButton action={refreshTrackingAction} fields={{ shipmentId: s.id }} label="Refresh tracking" variant="outline" />
                  )}
                </div>
                {s.pickupScheduledAt && <p className="text-muted-foreground">Pickup: {when(s.pickupScheduledAt)}</p>}
                {events.length > 0 && (
                  <ol className="flex flex-col gap-1 border-l pl-3">
                    {events.slice(0, 10).map((e, i) => (
                      <li key={`${e.at}-${i}`}>
                        {e.status} <span className="text-muted-foreground">· {e.at}{e.location ? ` · ${e.location}` : ""}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            );
          })}
          {forward.some((s) => s.status?.toUpperCase().startsWith("RTO")) && (
            <p className="text-sm text-destructive">
              The parcel is coming back to you (RTO). When it arrives, check it, then contact the customer or refund
              them.
            </p>
          )}
        </section>
      )}

      {/* ── Items and totals ── */}
      <section aria-labelledby="items-heading" className="rounded-lg border bg-card">
        <h2 id="items-heading" className="border-b px-5 py-3 font-semibold">
          Items
        </h2>
        <ul className="divide-y text-sm">
          {order.items.map((item) => (
            <li key={item.id} className="flex justify-between gap-4 px-5 py-3">
              <div>
                <p className="font-medium">{item.productName}</p>
                <p className="text-muted-foreground">
                  {item.color} · {item.size} · SKU {item.sku} · Qty {item.quantity} × {formatINR(item.unitPricePaise)}
                </p>
              </div>
              <p className="tabular-nums">{formatINR(item.lineTotalPaise)}</p>
            </li>
          ))}
        </ul>
        <dl className="flex flex-col gap-1 border-t px-5 py-4 text-sm">
          <Row label="Items" value={formatINR(order.subtotalPaise)} />
          {order.discountPaise > 0 && <Row label={`Coupon ${order.couponCode ?? ""}`} value={`−${formatINR(order.discountPaise)}`} />}
          <Row label="Delivery" value={order.shippingPaise ? formatINR(order.shippingPaise) : "Free"} />
          {order.codFeePaise > 0 && <Row label="COD fee" value={formatINR(order.codFeePaise)} />}
          <div className="flex justify-between border-t pt-2 font-semibold">
            <dt>Total</dt>
            <dd className="tabular-nums">{formatINR(order.totalPaise)}</dd>
          </div>
        </dl>
      </section>

      <div className="grid gap-6 md:grid-cols-3">
        <section aria-labelledby="customer-heading" className="text-sm">
          <h2 id="customer-heading" className="mb-2 font-semibold">
            Customer
          </h2>
          <Link href={`/admin/customers/${order.user.id}`} className="font-medium hover:underline">
            {order.user.name}
          </Link>
          <p>{order.email}</p>
          <p>{order.phone}</p>
        </section>
        <section aria-labelledby="ship-to-heading">
          <h2 id="ship-to-heading" className="mb-2 font-semibold">
            Ship to
          </h2>
          <AddressText address={order.shippingAddress as AddressValues} />
        </section>
        <section aria-labelledby="payment-heading" className="text-sm">
          <h2 id="payment-heading" className="mb-2 font-semibold">
            Payments
          </h2>
          {order.payments.length === 0 && <p className="text-muted-foreground">None</p>}
          <ul className="flex flex-col gap-1">
            {order.payments.map((p) => (
              <li key={p.id}>
                {formatINR(p.amountPaise)} · {p.status}
                {p.method ? ` · ${p.method}` : ""}
                {p.razorpayPaymentId && <span className="block text-xs text-muted-foreground">{p.razorpayPaymentId}</span>}
                {p.errorDescription && <span className="block text-xs text-destructive">{p.errorDescription}</span>}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {order.refunds.length > 0 && (
        <section aria-labelledby="refunds-heading" className="text-sm">
          <h2 id="refunds-heading" className="mb-2 font-semibold">
            Refunds
          </h2>
          <ul className="flex flex-col gap-2">
            {order.refunds.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3">
                <span>
                  {formatINR(r.amountPaise)} · {r.status}
                  {r.razorpayRefundId ? ` · ${r.razorpayRefundId}` : ""}
                  {r.manualReference ? ` · ref. ${r.manualReference}` : ""}
                  {r.reason ? ` · ${r.reason}` : ""}
                </span>
                {r.status === "PENDING" && !r.razorpayRefundId && r.paymentId && (
                  <ActionButton action={retryRefundAction} fields={{ refundId: r.id }} label="Retry refund" variant="outline" />
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {order.returns.length > 0 && (
        <section aria-labelledby="returns-heading" className="text-sm">
          <h2 id="returns-heading" className="mb-2 font-semibold">
            Returns and exchanges
          </h2>
          <ul className="flex flex-col gap-2">
            {order.returns.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3">
                <StatusBadge {...RETURN_STATUS[r.status]} />
                <Link href={`/admin/returns/${r.id}`} className="hover:underline">
                  {r.type === "EXCHANGE" ? "Exchange" : "Return"}: {r.orderItem.productName} ({r.orderItem.color}, {r.orderItem.size}) × {r.quantity}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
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
