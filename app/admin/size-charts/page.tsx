import type { Metadata } from "next";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireAdmin } from "@/lib/session";
import { listSizeChartsForAdmin } from "@/server/admin/catalog";

export const metadata: Metadata = { title: "Size charts" };

// The admin check and data load stream in below the shared admin layout,
// so navigating between admin pages shows the skeleton straight away.
export default function AdminSizeChartsPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <AdminSizeChartsPageContent />
    </Suspense>
  );
}

async function AdminSizeChartsPageContent() {
  await requireAdmin();
  const charts = await listSizeChartsForAdmin();

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <AdminPageHeader
        title="Size charts"
        description="Shown on the product page. Attach one to each product in its editor."
        actions={
          <Button asChild>
            <Link href="/admin/size-charts/new">
              <PlusIcon />
              New size chart
            </Link>
          </Button>
        }
      />

      {charts.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
          No size charts yet.
        </p>
      ) : (
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Sizes</TableHead>
                <TableHead className="text-right">Products</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {charts.map((chart) => {
                const data = chart.data as { rows?: string[][] };
                return (
                  <TableRow key={chart.id}>
                    <TableCell className="font-medium">
                      <Link href={`/admin/size-charts/${chart.id}`} className="hover:underline">
                        {chart.name}
                      </Link>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {(data.rows ?? []).map((row) => row[0]).join(", ")}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {chart._count.products}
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
