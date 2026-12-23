import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LOW_STOCK_THRESHOLD } from "@/lib/config";
import { requireAdmin } from "@/lib/session";
import { getDashboardStats } from "@/server/admin/dashboard";
import { StatusBadge } from "@/components/orders/status-badge";
import { formatINR } from "@/lib/money";
import { ORDER_STATUS } from "@/lib/orders/status";

export const metadata: Metadata = { title: "Dashboard" };

const numberFormat = new Intl.NumberFormat("en-IN");

// The admin check and data load stream in below the shared admin layout,
// so navigating between admin pages shows the skeleton straight away.
export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <AdminDashboardPageContent />
    </Suspense>
  );
}

async function AdminDashboardPageContent() {
  await requireAdmin();
  const stats = await getDashboardStats();

  const tiles: { label: string; value: string; note?: string; href?: string }[] = [
    { label: "Orders today", value: numberFormat.format(stats.ordersToday), note: `${formatINR(stats.revenueTodayPaise)} (India time)` },
    { label: "Orders to ship", value: numberFormat.format(stats.ordersToShip), href: "/admin/orders?tab=to-ship" },
    { label: "Returns to handle", value: numberFormat.format(stats.openReturns), href: "/admin/returns" },
    { label: "Reviews waiting", value: numberFormat.format(stats.pendingReviews), href: "/admin/reviews" },
    { label: "Active products", value: numberFormat.format(stats.activeProducts), note: `${stats.draftProducts} draft` },
    { label: "Units in stock", value: numberFormat.format(stats.unitsInStock) },
    { label: "Customers", value: numberFormat.format(stats.customers), href: "/admin/customers" },
  ];

  return (
    <div className="flex max-w-6xl flex-col gap-8">
      <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {tiles.map((tile) => (
          <Card key={tile.label}>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {tile.label}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold tabular-nums">
                {tile.href ? (
                  <Link href={tile.href} className="hover:underline">
                    {tile.value}
                  </Link>
                ) : (
                  tile.value
                )}
              </p>
              {tile.note && (
                <p className="mt-1 text-xs text-muted-foreground">{tile.note}</p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent orders</CardTitle>
        </CardHeader>
        <CardContent>
          {stats.recentOrders.length === 0 ? (
            <p className="text-sm text-muted-foreground">No orders yet.</p>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {stats.recentOrders.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center gap-3">
                  <Link href={`/admin/orders/${o.id}`} className="font-medium hover:underline">
                    #{o.number}
                  </Link>
                  <span className="text-muted-foreground">{o.email}</span>
                  <span className="tabular-nums">{formatINR(o.totalPaise)}</span>
                  <StatusBadge {...ORDER_STATUS[o.status]} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Low stock</CardTitle>
          <p className="text-sm text-muted-foreground">
            Active sizes with {LOW_STOCK_THRESHOLD} or fewer units left.
          </p>
        </CardHeader>
        <CardContent>
          {stats.lowStock.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Everything is well stocked.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground">
                  <tr className="border-b">
                    <th scope="col" className="py-2 pr-4 font-medium">Product</th>
                    <th scope="col" className="py-2 pr-4 font-medium">Colour / size</th>
                    <th scope="col" className="py-2 pr-4 font-medium">SKU</th>
                    <th scope="col" className="py-2 text-right font-medium">Stock</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.lowStock.map((v) => (
                    <tr key={v.id} className="border-b last:border-0">
                      <td className="py-2 pr-4">{v.product.name}</td>
                      <td className="py-2 pr-4">
                        {v.color} / {v.size}
                      </td>
                      <td className="py-2 pr-4 font-mono text-xs">{v.sku}</td>
                      <td className="py-2 text-right">
                        <Badge variant={v.stock === 0 ? "destructive" : "secondary"}>
                          {v.stock === 0 ? "Out of stock" : v.stock}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
