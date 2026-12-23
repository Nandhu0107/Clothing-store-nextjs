import type { Metadata } from "next";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import { CollectionForm } from "@/components/admin/catalog-forms";
import { AdminPageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "New collection" };

// The admin check and data load stream in below the shared admin layout,
// so navigating between admin pages shows the skeleton straight away.
export default function NewCollectionPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <NewCollectionPageContent />
    </Suspense>
  );
}

async function NewCollectionPageContent() {
  await requireAdmin();
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="New collection"
        back={{ href: "/admin/collections", label: "Collections" }}
      />
      <CollectionForm />
    </div>
  );
}
