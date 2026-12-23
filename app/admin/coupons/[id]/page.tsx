import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import { CouponForm } from "@/components/admin/commerce-forms";
import { DeleteForm } from "@/components/admin/delete-form";
import { AdminPageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/session";
import { toIstInput } from "@/lib/validators/coupon";
import { deleteCouponAction } from "@/server/actions/admin/commerce";
import { getCouponForAdmin } from "@/server/admin/coupons";

export const metadata: Metadata = { title: "Edit coupon" };

export default function EditCouponPage(props: PageProps<"/admin/coupons/[id]">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <EditCouponContent {...props} />
    </Suspense>
  );
}

const rupees = (paise: number | null) => (paise === null ? "" : String(paise / 100));

async function EditCouponContent({ params }: PageProps<"/admin/coupons/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const coupon = await getCouponForAdmin(id);
  if (!coupon) notFound();

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={coupon.code}
        description={`Used ${coupon.usedCount} time${coupon.usedCount === 1 ? "" : "s"}.`}
        back={{ href: "/admin/coupons", label: "Coupons" }}
        actions={
          <DeleteForm
            action={deleteCouponAction}
            id={coupon.id}
            confirmText={
              coupon.usedCount > 0
                ? "This coupon has been used, so it will be switched off instead of deleted. Continue?"
                : `Delete coupon ${coupon.code}?`
            }
          />
        }
      />
      <CouponForm
        coupon={{
          id: coupon.id,
          code: coupon.code,
          description: coupon.description ?? "",
          type: coupon.type,
          value: coupon.type === "PERCENT" ? String(coupon.value) : rupees(coupon.value),
          minOrder: rupees(coupon.minOrderPaise),
          maxDiscount: rupees(coupon.maxDiscountPaise),
          usageLimit: coupon.usageLimit?.toString() ?? "",
          perUserLimit: coupon.perUserLimit?.toString() ?? "",
          startsAt: toIstInput(coupon.startsAt),
          endsAt: toIstInput(coupon.endsAt),
          isActive: coupon.isActive,
        }}
      />
    </div>
  );
}
