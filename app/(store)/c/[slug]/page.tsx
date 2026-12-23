import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { ListingSkeleton, ProductListing } from "@/components/store/listing/product-listing";
import { getCategoryBySlug, getCategorySlugs } from "@/server/catalog";

// Prerender every category at build time; new ones render on first visit.
export async function generateStaticParams() {
  const slugs = await getCategorySlugs();
  return slugs.length ? slugs.map((slug) => ({ slug })) : [{ slug: "__none__" }];
}

export async function generateMetadata({ params }: PageProps<"/c/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);
  if (!category) return { title: "Category not found" };
  const name = category.parent ? `${category.parent.name} ${category.name}` : category.name;
  return {
    title: name,
    description: category.description ?? `Shop ${name.toLowerCase()} online.`,
    alternates: { canonical: `/c/${category.slug}` },
  };
}

export default function CategoryPage({ params, searchParams }: PageProps<"/c/[slug]">) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Suspense fallback={<ListingSkeleton />}>
        <CategoryContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function CategoryContent({ params, searchParams }: PageProps<"/c/[slug]">) {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);
  if (!category) notFound();

  return (
    <>
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          ...(category.parent
            ? [{ label: category.parent.name, href: `/c/${category.parent.slug}` }]
            : []),
          { label: category.name },
        ]}
      />
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">
        {category.parent ? `${category.parent.name} ${category.name}` : category.name}
      </h1>
      {category.description && (
        <p className="mt-2 max-w-2xl text-muted-foreground">{category.description}</p>
      )}
      {category.children.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2">
          {category.children.map((child) => (
            <li key={child.id}>
              <Link
                href={`/c/${child.slug}`}
                className="inline-flex h-8 items-center rounded-full border px-4 text-sm hover:bg-muted"
              >
                {child.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-8">
        <Suspense fallback={<ListingSkeleton />}>
          <ProductListing
            scope={{ categoryIds: category.categoryIds }}
            basePath={`/c/${category.slug}`}
            searchParams={searchParams}
          />
        </Suspense>
      </div>
    </>
  );
}
