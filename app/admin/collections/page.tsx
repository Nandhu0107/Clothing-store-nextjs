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
import { listCollectionsForAdmin } from "@/server/admin/catalog";

export const metadata: Metadata = { title: "Collections" };

// The admin check and data load stream in below the shared admin layout,
// so navigating between admin pages shows the skeleton straight away.
export default function AdminCollectionsPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <AdminCollectionsPageContent />
    </Suspense>
  );
}

async function AdminCollectionsPageContent() {
  await requireAdmin();
  const collections = await listCollectionsForAdmin();

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <AdminPageHeader
        title="Collections"
        description="Hand-picked groups such as New arrivals or Festive edit. Products can be in several."
        actions={
          <Button asChild>
            <Link href="/admin/collections/new">
              <PlusIcon />
              New collection
            </Link>
          </Button>
        }
      />

      {collections.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
          No collections yet.
        </p>
      ) : (
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>URL</TableHead>
                <TableHead className="text-right">Products</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {collections.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">
                    <Link href={`/admin/collections/${c.id}`} className="hover:underline">
                      {c.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">/collections/{c.slug}</TableCell>
                  <TableCell className="text-right tabular-nums">{c._count.products}</TableCell>
                  <TableCell>
                    {c.isActive ? (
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
