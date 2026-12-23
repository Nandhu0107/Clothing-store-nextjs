import type { Metadata } from "next";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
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
import { listCategoriesForAdmin } from "@/server/admin/catalog";

export const metadata: Metadata = { title: "Categories" };

// The admin check and data load stream in below the shared admin layout,
// so navigating between admin pages shows the skeleton straight away.
export default function AdminCategoriesPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <AdminCategoriesPageContent />
    </Suspense>
  );
}

async function AdminCategoriesPageContent() {
  await requireAdmin();
  const categories = await listCategoriesForAdmin();
  const rows = categories.flatMap((parent) => [
    { ...parent, depth: 0 },
    ...parent.children.map((child) => ({ ...child, depth: 1 })),
  ]);

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <AdminPageHeader
        title="Categories"
        description="Two levels, e.g. Men › T-Shirts. A top-level page also lists its sub-categories’ products."
        actions={
          <Button asChild>
            <Link href="/admin/categories/new">
              <PlusIcon />
              New category
            </Link>
          </Button>
        }
      />

      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
          No categories yet.
        </p>
      ) : (
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>URL</TableHead>
                <TableHead className="text-right">Products</TableHead>
                <TableHead className="text-right">Order</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className={row.depth ? "pl-8" : "font-medium"}>
                    <Link href={`/admin/categories/${row.id}`} className="hover:underline">
                      {row.depth ? "↳ " : ""}
                      {row.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">/c/{row.slug}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row._count.products}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{row.position}</TableCell>
                  <TableCell>
                    {row.isActive ? (
                      <Badge variant="secondary">Visible</Badge>
                    ) : (
                      <Badge variant="outline">Hidden</Badge>
                    )}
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
