import type { Metadata } from "next";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ProductEditor } from "@/components/admin/product-editor/product-editor";
import { requireAdmin } from "@/lib/session";
import { getProductEditorOptions } from "@/server/admin/catalog";

export const metadata: Metadata = { title: "New product" };

// The admin check and data load stream in below the shared admin layout,
// so navigating between admin pages shows the skeleton straight away.
export default function NewProductPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <NewProductPageContent />
    </Suspense>
  );
}

async function NewProductPageContent() {
  await requireAdmin();
  const options = await getProductEditorOptions();

  return (
    <div className="flex max-w-7xl flex-col gap-2">
      <AdminPageHeader title="New product" back={{ href: "/admin/products", label: "Products" }} />
      <ProductEditor options={options} />
    </div>
  );
}
