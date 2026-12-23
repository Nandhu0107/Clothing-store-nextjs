import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import { AdminPageHeader } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/orders/status-badge";
import { AddressText } from "@/components/store/address/address-text";
import { formatINR } from "@/lib/money";
import { ORDER_STATUS } from "@/lib/orders/status";
import { requireAdmin } from "@/lib/session";
import { getCustomerForAdmin } from "@/server/admin/orders";

export const metadata: Metadata = { title: "Customer" };

export default function AdminCustomerPage(props: PageProps<"/admin/customers/[id]">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <CustomerContent {...props} />
    </Suspense>
  );
}

async function CustomerContent({ params }: PageProps<"/admin/customers/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const customer = await getCustomerForAdmin(id);
  if (!customer) notFound();

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <AdminPageHeader title={customer.name} description={customer.email} back={{ href: "/admin/customers", label: "Customers" }} />
      <section aria-labelledby="orders-heading">
        <h2 id="orders-heading" className="mb-2 font-semibold">
          Orders
        </h2>
        {customer.orders.length === 0 ? (
          <p className="text-sm text-muted-foreground">No orders yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {customer.orders.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-3 text-sm">
                <Link href={`/admin/orders/${o.id}`} className="font-medium hover:underline">
                  #{o.number}
                </Link>
                <span className="text-muted-foreground">
                  {o.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}
                </span>
                <span className="tabular-nums">{formatINR(o.totalPaise)}</span>
                <StatusBadge {...ORDER_STATUS[o.status]} />
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="addresses-heading">
        <h2 id="addresses-heading" className="mb-2 font-semibold">
          Addresses
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {customer.addresses.map((a) => (
            <div key={a.id} className="rounded-lg border bg-card p-3">
              <AddressText address={a} />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
