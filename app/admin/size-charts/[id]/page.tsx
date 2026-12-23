import type { Metadata } from "next";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import { notFound } from "next/navigation";
import { SizeChartForm } from "@/components/admin/catalog-forms";
import { DeleteForm } from "@/components/admin/delete-form";
import { AdminPageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/session";
import { deleteSizeChart } from "@/server/actions/admin/catalog";
import { getSizeChartForAdmin } from "@/server/admin/catalog";

export const metadata: Metadata = { title: "Edit size chart" };

// The admin check and data load stream in below the shared admin layout,
// so navigating between admin pages shows the skeleton straight away.
export default function EditSizeChartPage(props: PageProps<"/admin/size-charts/[id]">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <EditSizeChartPageContent {...props} />
    </Suspense>
  );
}

async function EditSizeChartPageContent({
  params,
}: PageProps<"/admin/size-charts/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const chart = await getSizeChartForAdmin(id);
  if (!chart) notFound();
  const data = chart.data as { columns: string[]; rows: string[][] };
  const used = chart._count.products;

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={chart.name}
        description={`Used by ${used} product(s)`}
        back={{ href: "/admin/size-charts", label: "Size charts" }}
        actions={
          <DeleteForm
            action={deleteSizeChart}
            id={chart.id}
            confirmText={
              used
                ? `Delete “${chart.name}”? ${used} product(s) will no longer show a size chart.`
                : `Delete “${chart.name}”?`
            }
          />
        }
      />
      <SizeChartForm
        key={chart.updatedAt.toISOString()}
        chart={{ id: chart.id, name: chart.name, columns: data.columns, rows: data.rows }}
      />
    </div>
  );
}
