import type { Metadata } from "next";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import { SizeChartForm } from "@/components/admin/catalog-forms";
import { AdminPageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "New size chart" };

// The admin check and data load stream in below the shared admin layout,
// so navigating between admin pages shows the skeleton straight away.
export default function NewSizeChartPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <NewSizeChartPageContent />
    </Suspense>
  );
}

async function NewSizeChartPageContent() {
  await requireAdmin();
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="New size chart"
        back={{ href: "/admin/size-charts", label: "Size charts" }}
      />
      <SizeChartForm />
    </div>
  );
}
