import type { Metadata } from "next";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import Form from "next/form";
import Image from "next/image";
import Link from "next/link";
import { PlusIcon, SearchIcon } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LOW_STOCK_THRESHOLD } from "@/lib/config";
import { formatINR } from "@/lib/money";
import { requireAdmin } from "@/lib/session";
import { listProductsForAdmin } from "@/server/admin/catalog";

export const metadata: Metadata = { title: "Products" };

const STATUSES = ["DRAFT", "ACTIVE", "ARCHIVED"] as const;
type Status = (typeof STATUSES)[number];

const STATUS_BADGE: Record<Status, { label: string; variant: "default" | "secondary" | "outline" }> = {
  ACTIVE: { label: "Active", variant: "default" },
  DRAFT: { label: "Draft", variant: "secondary" },
  ARCHIVED: { label: "Archived", variant: "outline" },
};

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });

// The admin check and data load stream in below the shared admin layout,
// so navigating between admin pages shows the skeleton straight away.
export default function AdminProductsPage(props: PageProps<"/admin/products">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <AdminProductsPageContent {...props} />
    </Suspense>
  );
}

async function AdminProductsPageContent({ searchParams }: PageProps<"/admin/products">) {
  await requireAdmin();
  const params = await searchParams;
  const q = first(params.q)?.trim().slice(0, 100) ?? "";
  const statusParam = first(params.status);
  const status = STATUSES.find((s) => s === statusParam);
  const page = Math.max(1, Number.parseInt(first(params.page) ?? "1", 10) || 1);

  const { products, total, pageCount } = await listProductsForAdmin({ q, status, page });

  const href = (changes: { status?: Status | null; page?: number }) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    const nextStatus = changes.status === undefined ? status : changes.status;
    if (nextStatus) sp.set("status", nextStatus);
    if (changes.page && changes.page > 1) sp.set("page", String(changes.page));
    const s = sp.toString();
    return s ? `/admin/products?${s}` : "/admin/products";
  };

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <AdminPageHeader
        title="Products"
        description={`${total} product(s)`}
        actions={
          <Button asChild>
            <Link href="/admin/products/new">
              <PlusIcon />
              New product
            </Link>
          </Button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Filter by status" className="flex flex-wrap gap-1">
          {[null, ...STATUSES].map((s) => {
            const active = (s ?? undefined) === status;
            return (
              <Link
                key={s ?? "all"}
                href={href({ status: s, page: 1 })}
                aria-current={active ? "page" : undefined}
                className={
                  active
                    ? "rounded-md bg-muted px-3 py-1.5 text-sm font-medium"
                    : "rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted"
                }
              >
                {s ? STATUS_BADGE[s].label : "All"}
              </Link>
            );
          })}
        </nav>
        <Form action="/admin/products" className="flex gap-2" role="search">
          {status && <input type="hidden" name="status" value={status} />}
          <Input
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Name, URL or SKU"
            aria-label="Search products"
            className="w-56"
          />
          <Button type="submit" variant="outline" size="icon" aria-label="Search">
            <SearchIcon />
          </Button>
        </Form>
      </div>

      {products.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center">
          <p className="font-medium">{q || status ? "No products match." : "No products yet."}</p>
          {!q && !status && (
            <Button asChild className="mt-4">
              <Link href="/admin/products/new">Add your first product</Link>
            </Button>
          )}
        </div>
      ) : (
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-14"><span className="sr-only">Photo</span></TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Category</TableHead>
                <TableHead className="text-right">From</TableHead>
                <TableHead className="text-right">Stock</TableHead>
                <TableHead>Updated</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <div className="relative h-12 w-9 overflow-hidden rounded bg-muted">
                      {p.imageUrl && (
                        <Image src={p.imageUrl} alt="" fill sizes="36px" className="object-cover" />
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Link href={`/admin/products/${p.id}`} className="font-medium hover:underline">
                      {p.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">{p.variantCount} variant(s)</p>
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_BADGE[p.status].variant}>
                      {STATUS_BADGE[p.status].label}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{p.categoryName ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {p.minPricePaise > 0 ? formatINR(p.minPricePaise) : "—"}
                  </TableCell>
                  <TableCell
                    className={
                      p.stock <= LOW_STOCK_THRESHOLD
                        ? "text-right font-medium text-amber-700 tabular-nums dark:text-amber-400"
                        : "text-right tabular-nums"
                    }
                  >
                    {p.stock}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {dateFormat.format(p.updatedAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {pageCount > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Page {page} of {pageCount}
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Button asChild variant="outline" size="sm">
                <Link href={href({ page: page - 1 })}>Previous</Link>
              </Button>
            )}
            {page < pageCount && (
              <Button asChild variant="outline" size="sm">
                <Link href={href({ page: page + 1 })}>Next</Link>
              </Button>
            )}
          </div>
        </nav>
      )}
    </div>
  );
}
