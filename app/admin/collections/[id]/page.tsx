import type { Metadata } from "next";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import { notFound } from "next/navigation";
import { CollectionForm } from "@/components/admin/catalog-forms";
import { DeleteForm } from "@/components/admin/delete-form";
import { AdminPageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/session";
import { deleteCollection } from "@/server/actions/admin/catalog";
import { getCollectionForAdmin } from "@/server/admin/catalog";

export const metadata: Metadata = { title: "Edit collection" };

// The admin check and data load stream in below the shared admin layout,
// so navigating between admin pages shows the skeleton straight away.
export default function EditCollectionPage(props: PageProps<"/admin/collections/[id]">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <EditCollectionPageContent {...props} />
    </Suspense>
  );
}

async function EditCollectionPageContent({
  params,
}: PageProps<"/admin/collections/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const collection = await getCollectionForAdmin(id);
  if (!collection) notFound();

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={collection.name}
        description={`${collection._count.products} product(s)`}
        back={{ href: "/admin/collections", label: "Collections" }}
        actions={
          <DeleteForm
            action={deleteCollection}
            id={collection.id}
            confirmText={`Delete “${collection.name}”? Its products are kept.`}
          />
        }
      />
      <CollectionForm key={collection.updatedAt.toISOString()} collection={collection} />
    </div>
  );
}
