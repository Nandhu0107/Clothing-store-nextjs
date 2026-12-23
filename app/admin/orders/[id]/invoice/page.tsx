import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import { TaxInvoice } from "@/components/orders/tax-invoice";
import { BackLink } from "@/components/store/orders/back-link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { getBusinessSettings } from "@/server/settings";

export const metadata: Metadata = { title: "Invoice" };

export default function AdminInvoicePage(props: PageProps<"/admin/orders/[id]/invoice">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <Invoice {...props} />
    </Suspense>
  );
}

async function Invoice({ params }: PageProps<"/admin/orders/[id]/invoice">) {
  await requireAdmin();
  const { id } = await params;
  const [order, business] = await Promise.all([
    db.order.findUnique({ where: { id }, include: { items: { orderBy: { id: "asc" } } } }),
    getBusinessSettings(),
  ]);
  if (!order?.invoiceNumber || !order.invoicedAt) notFound();
  return (
    <div className="flex flex-col gap-4">
      <BackLink href={`/admin/orders/${order.id}`} label={`Order #${order.number}`} />
      <TaxInvoice order={{ ...order, invoiceNumber: order.invoiceNumber, invoicedAt: order.invoicedAt }} business={business} />
    </div>
  );
}
