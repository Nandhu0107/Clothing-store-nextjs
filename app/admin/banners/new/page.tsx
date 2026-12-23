import type { Metadata } from "next";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import { BannerForm } from "@/components/admin/banner-form";
import { AdminPageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "New banner" };

export default function NewBannerPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <NewBanner />
    </Suspense>
  );
}

async function NewBanner() {
  await requireAdmin();
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader title="New banner" back={{ href: "/admin/banners", label: "Banners" }} />
      <BannerForm />
    </div>
  );
}
