import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { ListingSkeleton, ProductListing } from "@/components/store/listing/product-listing";
import { getCollectionBySlug, getCollectionSlugs } from "@/server/catalog";

export async function generateStaticParams() {
  const slugs = await getCollectionSlugs();
  return slugs.length ? slugs.map((slug) => ({ slug })) : [{ slug: "__none__" }];
}

export async function generateMetadata({
  params,
}: PageProps<"/collections/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const collection = await getCollectionBySlug(slug);
  if (!collection) return { title: "Collection not found" };
  return {
    title: collection.name,
    description: collection.description ?? `Shop our ${collection.name} collection.`,
    alternates: { canonical: `/collections/${collection.slug}` },
  };
}

export default function CollectionPage({
  params,
  searchParams,
}: PageProps<"/collections/[slug]">) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Suspense fallback={<ListingSkeleton />}>
        <CollectionContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function CollectionContent({ params, searchParams }: PageProps<"/collections/[slug]">) {
  const { slug } = await params;
  const collection = await getCollectionBySlug(slug);
  if (!collection) notFound();

  return (
    <>
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: collection.name }]} />
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">{collection.name}</h1>
      {collection.description && (
        <p className="mt-2 max-w-2xl text-muted-foreground">{collection.description}</p>
      )}
      <div className="mt-8">
        <Suspense fallback={<ListingSkeleton />}>
          <ProductListing
            scope={{ collectionSlug: collection.slug }}
            basePath={`/collections/${collection.slug}`}
            searchParams={searchParams}
          />
        </Suspense>
      </div>
    </>
  );
}
