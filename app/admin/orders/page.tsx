import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import { AdminPageHeader } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/orders/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatINR } from "@/lib/money";
import { ORDER_STATUS } from "@/lib/orders/status";
import { requireAdmin } from "@/lib/session";
import { cn } from "@/lib/utils";
import { listOrdersForAdmin, ORDER_TABS, type OrderTab } from "@/server/admin/orders";

export const metadata: Metadata = { title: "Orders" };

export default function AdminOrdersPage(props: PageProps<"/admin/orders">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <OrdersContent {...props} />
    </Suspense>
  );
}

const when = (d: Date) =>
  d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

async function OrdersContent({ searchParams }: PageProps<"/admin/orders">) {
  await requireAdmin();
  const sp = await searchParams;
  const tab = (typeof sp.tab === "string" && sp.tab in ORDER_TABS ? sp.tab : "to-ship") as OrderTab;
  const q = typeof sp.q === "string" ? sp.q : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const { orders, pages, tabCounts } = await listOrdersForAdmin({ tab, q, page });
  const href = (next: { tab?: string; page?: number }) => {
    const params = new URLSearchParams({ tab: next.tab ?? tab });
    if (q) params.set("q", q);
    if (next.page && next.page > 1) params.set("page", String(next.page));
    return `/admin/orders?${params}`;
  };

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <AdminPageHeader title="Orders" description="Pack, ship and track orders. Times are India time." />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Order status" className="flex flex-wrap gap-1">
          {Object.entries(ORDER_TABS).map(([key, t]) => (
            <Link
              key={key}
              href={href({ tab: key })}
              aria-current={key === tab ? "page" : undefined}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm",
                key === tab ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {t.label} ({tabCounts[key as OrderTab]})
            </Link>
          ))}
        </nav>
        <form className="flex gap-2" action="/admin/orders">
          <input type="hidden" name="tab" value={tab} />
          <Input name="q" defaultValue={q} placeholder="Order no., email, phone" aria-label="Search orders" className="w-56" />
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>
      </div>
      {orders.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">No orders here.</p>
      ) : (
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order</TableHead>
                <TableHead>Placed</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead className="text-right">Items</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead>Payment</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="font-medium">
                    <Link href={`/admin/orders/${o.id}`} className="hover:underline">
                      #{o.number}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{when(o.placedAt ?? o.createdAt)}</TableCell>
                  <TableCell>{o.user.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{o.items.reduce((s, i) => s + i.quantity, 0)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatINR(o.totalPaise)}</TableCell>
                  <TableCell>{o.totalPaise === 0 ? "Exchange" : o.paymentMethod === "COD" ? "COD" : "Online"}</TableCell>
                  <TableCell>
                    <StatusBadge {...ORDER_STATUS[o.status]} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {pages > 1 && (
        <div className="flex gap-2">
          {page > 1 && (
            <Button variant="outline" asChild>
              <Link href={href({ page: page - 1 })}>Previous</Link>
            </Button>
          )}
          {page < pages && (
            <Button variant="outline" asChild>
              <Link href={href({ page: page + 1 })}>Next</Link>
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
