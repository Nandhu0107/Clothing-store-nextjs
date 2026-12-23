import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ActionButton } from "@/components/orders/action-button";
import { StatusBadge } from "@/components/orders/status-badge";
import { AddressText } from "@/components/store/address/address-text";
import type { AddressValues } from "@/components/store/address/address-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatINR } from "@/lib/money";
import { RETURN_STATUS } from "@/lib/orders/status";
import { requireAdmin } from "@/lib/session";
import {
  approveReturnAction,
  receiveReturnAction,
  refundReturnAction,
  rejectReturnAction,
  sendExchangeAction,
} from "@/server/actions/admin/orders";
import { getReturnForAdmin } from "@/server/admin/orders";
import { returnRefundAmount } from "@/server/returns";

export const metadata: Metadata = { title: "Return" };

export default function AdminReturnPage(props: PageProps<"/admin/returns/[id]">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <ReturnContent {...props} />
    </Suspense>
  );
}

async function ReturnContent({ params }: PageProps<"/admin/returns/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const data = await getReturnForAdmin(id);
  if (!data) notFound();
  const { request, exchangeVariant, pickup } = data;
  const refundPaise = await returnRefundAmount(request.id);
  const fields = { returnId: request.id, orderId: request.orderId };
  const isCod = request.order.paymentMethod === "COD";

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <AdminPageHeader
        title={`${request.type === "EXCHANGE" ? "Exchange" : "Return"} for order #${request.order.number}`}
        back={{ href: "/admin/returns", label: "Returns" }}
        actions={<StatusBadge {...RETURN_STATUS[request.status]} />}
      />

      <dl className="grid grid-cols-[10rem_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-muted-foreground">Item</dt>
        <dd>
          {request.orderItem.productName} ({request.orderItem.color}, {request.orderItem.size}) · SKU {request.orderItem.sku} × {request.quantity}
        </dd>
        {exchangeVariant && (
          <>
            <dt className="text-muted-foreground">Wants instead</dt>
            <dd>
              {exchangeVariant.color}, {exchangeVariant.size} · {exchangeVariant.stock} in stock
            </dd>
          </>
        )}
        <dt className="text-muted-foreground">Reason</dt>
        <dd>{request.reason}</dd>
        {request.details && (
          <>
            <dt className="text-muted-foreground">Customer&apos;s note</dt>
            <dd className="whitespace-pre-line">{request.details}</dd>
          </>
        )}
        <dt className="text-muted-foreground">Refund due</dt>
        <dd>
          {formatINR(refundPaise)} ({isCod ? "cash on delivery: send by UPI or bank transfer" : "back to the original payment"})
        </dd>
        <dt className="text-muted-foreground">Customer</dt>
        <dd>
          {request.user.name} · {request.order.email} · {request.order.phone}
        </dd>
        <dt className="text-muted-foreground">Order</dt>
        <dd>
          <Link href={`/admin/orders/${request.order.id}`} className="hover:underline">
            #{request.order.number}
          </Link>
        </dd>
        {pickup && (
          <>
            <dt className="text-muted-foreground">Pickup</dt>
            <dd>
              {pickup.courierName} · AWB {pickup.awb} · {pickup.status}
            </dd>
          </>
        )}
        {request.adminNote && (
          <>
            <dt className="text-muted-foreground">Note</dt>
            <dd>{request.adminNote}</dd>
          </>
        )}
        {request.replacementOrderId && (
          <>
            <dt className="text-muted-foreground">Replacement</dt>
            <dd>
              <Link href={`/admin/orders/${request.replacementOrderId}`} className="hover:underline">
                Open the replacement order
              </Link>
            </dd>
          </>
        )}
      </dl>

      <section className="text-sm">
        <h2 className="mb-2 font-semibold">Pick up from</h2>
        <AddressText address={request.order.shippingAddress as AddressValues} />
      </section>

      <section aria-labelledby="next-heading" className="flex flex-col gap-4 rounded-lg border bg-card p-5">
        <h2 id="next-heading" className="font-semibold">
          Next step
        </h2>
        {request.status === "REQUESTED" && (
          <div className="flex flex-wrap items-start gap-6">
            <ActionButton action={approveReturnAction} fields={fields} label="Approve" pendingLabel="Approving…" />
            <ActionButton action={rejectReturnAction} fields={fields} label="Decline" variant="outline" className="w-72">
              <Label htmlFor="note">Reason for the customer</Label>
              <Input id="note" name="note" maxLength={300} />
            </ActionButton>
          </div>
        )}
        {(request.status === "APPROVED" || request.status === "PICKED_UP") && (
          <ActionButton action={receiveReturnAction} fields={fields} label="Mark as received" className="w-72">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="restock" defaultChecked className="size-4 accent-foreground" />
              Good condition: put back in stock
            </label>
          </ActionButton>
        )}
        {request.status === "RECEIVED" && (
          <div className="flex flex-wrap items-start gap-6">
            {request.type === "EXCHANGE" && (
              <ActionButton action={sendExchangeAction} fields={fields} label="Send the new size" pendingLabel="Creating…" />
            )}
            <ActionButton
              action={refundReturnAction}
              fields={fields}
              label={`Refund ${formatINR(refundPaise)}`}
              variant={request.type === "EXCHANGE" ? "outline" : "default"}
              confirm={`Refund ${formatINR(refundPaise)}?`}
              className="w-80"
            >
              {isCod && (
                <>
                  <Label htmlFor="manualReference">UPI / bank reference of the refund you sent</Label>
                  <Input id="manualReference" name="manualReference" maxLength={60} />
                </>
              )}
            </ActionButton>
          </div>
        )}
        {["REFUNDED", "EXCHANGED", "REJECTED", "CLOSED"].includes(request.status) && (
          <p className="text-sm text-muted-foreground">This request is finished.</p>
        )}
      </section>
    </div>
  );
}
