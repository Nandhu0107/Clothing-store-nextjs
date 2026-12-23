import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatINR } from "@/lib/money";
import { requireAdmin } from "@/lib/session";
import { listCustomersForAdmin } from "@/server/admin/orders";

export const metadata: Metadata = { title: "Customers" };

export default function AdminCustomersPage(props: PageProps<"/admin/customers">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <CustomersContent {...props} />
    </Suspense>
  );
}

async function CustomersContent({ searchParams }: PageProps<"/admin/customers">) {
  await requireAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const { customers, total, pages } = await listCustomersForAdmin({ q, page });

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <AdminPageHeader title="Customers" description={`${total} account${total === 1 ? "" : "s"}.`} />
      <form className="flex gap-2" action="/admin/customers">
        <Input name="q" defaultValue={q} placeholder="Name or email" aria-label="Search customers" className="w-64" />
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>
      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead className="text-right">Orders</TableHead>
              <TableHead className="text-right">Spent</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {customers.map((c) => (
              <TableRow key={c.id}>
                <TableCell>
                  <Link href={`/admin/customers/${c.id}`} className="font-medium hover:underline">
                    {c.name}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground">{c.email}</TableCell>
                <TableCell className="text-muted-foreground">
                  {c.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}
                </TableCell>
                <TableCell className="text-right tabular-nums">{c.orders}</TableCell>
                <TableCell className="text-right tabular-nums">{formatINR(c.spentPaise)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {pages > 1 && (
        <div className="flex gap-2">
          {page > 1 && (
            <Button variant="outline" asChild>
              <Link href={`/admin/customers?${new URLSearchParams({ q, page: String(page - 1) })}`}>Previous</Link>
            </Button>
          )}
          {page < pages && (
            <Button variant="outline" asChild>
              <Link href={`/admin/customers?${new URLSearchParams({ q, page: String(page + 1) })}`}>Next</Link>
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
