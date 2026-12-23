import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import { BannerForm } from "@/components/admin/banner-form";
import { DeleteForm } from "@/components/admin/delete-form";
import { AdminPageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/session";
import { toIstInput } from "@/lib/validators/coupon";
import { deleteBannerAction } from "@/server/actions/admin/banners";
import { getBannerForAdmin } from "@/server/banners";

export const metadata: Metadata = { title: "Edit banner" };

export default function EditBannerPage(props: PageProps<"/admin/banners/[id]">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <EditBanner {...props} />
    </Suspense>
  );
}

async function EditBanner({ params }: PageProps<"/admin/banners/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const banner = await getBannerForAdmin(id);
  if (!banner) notFound();
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={banner.title ?? "Banner"}
        back={{ href: "/admin/banners", label: "Banners" }}
        actions={<DeleteForm action={deleteBannerAction} id={banner.id} confirmText="Delete this banner?" />}
      />
      <BannerForm
        banner={{
          id: banner.id,
          title: banner.title ?? "",
          subtitle: banner.subtitle ?? "",
          imageUrl: banner.imageUrl,
          linkUrl: banner.linkUrl ?? "",
          position: String(banner.position),
          startsAt: toIstInput(banner.startsAt),
          endsAt: toIstInput(banner.endsAt),
          isActive: banner.isActive,
        }}
      />
    </div>
  );
}
