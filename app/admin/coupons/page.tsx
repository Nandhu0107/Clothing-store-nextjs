import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PlusIcon } from "lucide-react";
import AdminLoading from "@/app/admin/loading";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatINR } from "@/lib/money";
import { requireAdmin } from "@/lib/session";
import { listCouponsForAdmin } from "@/server/admin/coupons";

export const metadata: Metadata = { title: "Coupons" };

export default function AdminCouponsPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <AdminCouponsContent />
    </Suspense>
  );
}

const ist = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

async function AdminCouponsContent() {
  await requireAdmin();
  const coupons = await listCouponsForAdmin();
  const now = new Date();

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <AdminPageHeader
        title="Coupons"
        description="Codes shoppers enter at checkout. Used coupons can be switched off but not deleted."
        actions={
          <Button asChild>
            <Link href="/admin/coupons/new">
              <PlusIcon />
              New coupon
            </Link>
          </Button>
        }
      />
      {coupons.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">No coupons yet.</p>
      ) : (
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Discount</TableHead>
                <TableHead>Minimum</TableHead>
                <TableHead className="text-right">Used</TableHead>
                <TableHead>Valid</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {coupons.map((c) => {
                const ended = c.endsAt !== null && c.endsAt < now;
                return (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">
                      <Link href={`/admin/coupons/${c.id}`} className="hover:underline">
                        {c.code}
                      </Link>
                    </TableCell>
                    <TableCell>
                      {c.type === "PERCENT" ? `${c.value}%` : formatINR(c.value)}
                      {c.maxDiscountPaise !== null && ` (up to ${formatINR(c.maxDiscountPaise)})`}
                    </TableCell>
                    <TableCell>{c.minOrderPaise ? formatINR(c.minOrderPaise) : "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {c.usedCount}
                      {c.usageLimit !== null && ` / ${c.usageLimit}`}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {c.startsAt || c.endsAt
                        ? `${c.startsAt ? ist(c.startsAt) : "now"} – ${c.endsAt ? ist(c.endsAt) : "no end"}`
                        : "Always"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={c.isActive && !ended ? "default" : "secondary"}>
                        {!c.isActive ? "Off" : ended ? "Ended" : "Active"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
