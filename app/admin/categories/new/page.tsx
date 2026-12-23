import type { Metadata } from "next";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import { CategoryForm } from "@/components/admin/catalog-forms";
import { AdminPageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/session";
import { listCategoriesForAdmin } from "@/server/admin/catalog";

export const metadata: Metadata = { title: "New category" };

// The admin check and data load stream in below the shared admin layout,
// so navigating between admin pages shows the skeleton straight away.
export default function NewCategoryPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <NewCategoryPageContent />
    </Suspense>
  );
}

async function NewCategoryPageContent() {
  await requireAdmin();
  const categories = await listCategoriesForAdmin();

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="New category"
        back={{ href: "/admin/categories", label: "Categories" }}
      />
      <CategoryForm parents={categories.map(({ id, name }) => ({ id, name }))} />
    </div>
  );
}
