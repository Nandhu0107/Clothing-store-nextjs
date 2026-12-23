import type { Metadata } from "next";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import { notFound } from "next/navigation";
import { CategoryForm } from "@/components/admin/catalog-forms";
import { DeleteForm } from "@/components/admin/delete-form";
import { AdminPageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/session";
import { deleteCategory } from "@/server/actions/admin/catalog";
import { getCategoryForAdmin, listCategoriesForAdmin } from "@/server/admin/catalog";

export const metadata: Metadata = { title: "Edit category" };

// The admin check and data load stream in below the shared admin layout,
// so navigating between admin pages shows the skeleton straight away.
export default function EditCategoryPage(props: PageProps<"/admin/categories/[id]">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <EditCategoryPageContent {...props} />
    </Suspense>
  );
}

async function EditCategoryPageContent({ params }: PageProps<"/admin/categories/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const [category, categories] = await Promise.all([
    getCategoryForAdmin(id),
    listCategoriesForAdmin(),
  ]);
  if (!category) notFound();

  const { products, children } = category._count;
  const confirmText = [
    `Delete “${category.name}”?`,
    products ? `${products} product(s) will be left without a category.` : "",
    children ? `Its ${children} sub-categories will become top-level.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={category.name}
        description={`${products} product(s)`}
        back={{ href: "/admin/categories", label: "Categories" }}
        actions={<DeleteForm action={deleteCategory} id={category.id} confirmText={confirmText} />}
      />
      <CategoryForm
        key={category.updatedAt.toISOString()}
        category={category}
        parents={categories.map(({ id, name }) => ({ id, name }))}
      />
    </div>
  );
}
