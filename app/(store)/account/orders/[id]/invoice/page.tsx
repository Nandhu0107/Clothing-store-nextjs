import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import AccountLoading from "@/app/(store)/account/loading";
import { TaxInvoice } from "@/components/orders/tax-invoice";
import { BackLink } from "@/components/store/orders/back-link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { getBusinessSettings } from "@/server/settings";

export const metadata: Metadata = { title: "Tax invoice", robots: { index: false } };

export default function InvoicePage({ params }: PageProps<"/account/orders/[id]/invoice">) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Invoice params={params} />
    </Suspense>
  );
}

async function Invoice({ params }: Pick<PageProps<"/account/orders/[id]/invoice">, "params">) {
  const { id } = await params;
  const user = await requireUser(`/account/orders/${id}/invoice`);
  const [order, business] = await Promise.all([
    db.order.findFirst({ where: { id, userId: user.id }, include: { items: { orderBy: { id: "asc" } } } }),
    getBusinessSettings(),
  ]);
  if (!order?.invoiceNumber || !order.invoicedAt) notFound();
  return (
    <div className="flex flex-col gap-4">
      <BackLink href={`/account/orders/${order.id}`} label={`Order #${order.number}`} />
      <TaxInvoice order={{ ...order, invoiceNumber: order.invoiceNumber, invoicedAt: order.invoicedAt }} business={business} />
    </div>
  );
}
