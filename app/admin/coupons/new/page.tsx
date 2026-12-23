import type { Metadata } from "next";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import { CouponForm } from "@/components/admin/commerce-forms";
import { AdminPageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "New coupon" };

export default function NewCouponPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <NewCouponContent />
    </Suspense>
  );
}

async function NewCouponContent() {
  await requireAdmin();
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader title="New coupon" back={{ href: "/admin/coupons", label: "Coupons" }} />
      <CouponForm />
    </div>
  );
}
