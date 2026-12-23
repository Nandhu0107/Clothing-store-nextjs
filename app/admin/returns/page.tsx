import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import { AdminPageHeader } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/orders/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RETURN_STATUS } from "@/lib/orders/status";
import { requireAdmin } from "@/lib/session";
import { cn } from "@/lib/utils";
import { listReturnsForAdmin, RETURN_TABS, type ReturnTab } from "@/server/admin/orders";

export const metadata: Metadata = { title: "Returns" };

export default function AdminReturnsPage(props: PageProps<"/admin/returns">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <ReturnsContent {...props} />
    </Suspense>
  );
}

async function ReturnsContent({ searchParams }: PageProps<"/admin/returns">) {
  await requireAdmin();
  const sp = await searchParams;
  const tab = (sp.tab === "done" ? "done" : "open") as ReturnTab;
  const requests = await listReturnsForAdmin(tab);

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <AdminPageHeader title="Returns and exchanges" description="Approve, receive, then refund or send the new size." />
      <nav aria-label="Return status" className="flex gap-1">
        {Object.entries(RETURN_TABS).map(([key, t]) => (
          <Link
            key={key}
            href={`/admin/returns?tab=${key}`}
            aria-current={key === tab ? "page" : undefined}
            className={cn("rounded-md px-3 py-1.5 text-sm", key === tab ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted")}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {requests.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">Nothing here.</p>
      ) : (
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Request</TableHead>
                <TableHead>Order</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {requests.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <Link href={`/admin/returns/${r.id}`} className="font-medium hover:underline">
                      {r.type === "EXCHANGE" ? "Exchange" : "Return"}: {r.orderItem.productName} ({r.orderItem.size}) × {r.quantity}
                    </Link>
                  </TableCell>
                  <TableCell>#{r.order.number}{r.order.paymentMethod === "COD" ? " · COD" : ""}</TableCell>
                  <TableCell>{r.user.name}</TableCell>
                  <TableCell className="text-muted-foreground">{r.reason}</TableCell>
                  <TableCell>
                    <StatusBadge {...RETURN_STATUS[r.status]} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
