import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import AccountLoading from "@/app/(store)/account/loading";
import { StatusBadge } from "@/components/orders/status-badge";
import { BackLink } from "@/components/store/orders/back-link";
import { Button } from "@/components/ui/button";
import { formatINR } from "@/lib/money";
import { ORDER_STATUS } from "@/lib/orders/status";
import { requireUser } from "@/lib/session";
import { listCustomerOrders } from "@/server/orders";

export const metadata: Metadata = { title: "Your orders", robots: { index: false } };

export default function OrdersPage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <OrdersContent />
    </Suspense>
  );
}

const date = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

async function OrdersContent() {
  const user = await requireUser("/account/orders");
  const orders = await listCustomerOrders(user.id);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <BackLink href="/account" label="My account" />
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Your orders</h1>
      </div>
      {orders.length === 0 ? (
        <div className="flex flex-col items-start gap-4 rounded-lg border bg-card p-8">
          <p>You haven&apos;t ordered anything yet.</p>
          <Button asChild>
            <Link href="/shop">Start shopping</Link>
          </Button>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {orders.map((order) => {
            const status = ORDER_STATUS[order.status];
            const count = order.items.reduce((sum, i) => sum + i.quantity, 0);
            return (
              <li key={order.id}>
                <Link
                  href={`/account/orders/${order.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4 transition-colors hover:border-foreground/30"
                  aria-label={`Order #${order.number}, ${status.label}`}
                >
                  <div className="flex flex-col gap-1">
                    <p className="font-medium">Order #{order.number}</p>
                    <p className="text-sm text-muted-foreground">
                      {date(order.placedAt ?? order.createdAt)} · {count} item{count === 1 ? "" : "s"} ·{" "}
                      {order.items[0]?.productName}
                      {order.items.length > 1 ? ` and ${order.items.length - 1} more` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="tabular-nums">{formatINR(order.totalPaise)}</span>
                    <StatusBadge {...status} />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
