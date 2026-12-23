import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { ListingSkeleton, ProductListing } from "@/components/store/listing/product-listing";
import { getNavCategories } from "@/server/catalog";

export const metadata: Metadata = {
  title: "Shop all",
  description: "Browse all clothing: new arrivals, bestsellers and everyday essentials.",
};

export default async function ShopPage({ searchParams }: PageProps<"/shop">) {
  const categories = await getNavCategories();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Shop all" }]} />
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">Shop all</h1>
      {categories.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2">
          {categories.map((category) => (
            <li key={category.id}>
              <Link
                href={`/c/${category.slug}`}
                className="inline-flex h-8 items-center rounded-full border px-4 text-sm hover:bg-muted"
              >
                {category.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-8">
        <Suspense fallback={<ListingSkeleton />}>
          <ProductListing scope={{}} basePath="/shop" searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
