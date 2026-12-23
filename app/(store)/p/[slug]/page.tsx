import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { ProductCard } from "@/components/store/product-card";
import { DeliveryCheck } from "@/components/store/product/delivery-check";
import { ProductReviews } from "@/components/store/product/product-reviews";
import { ProductView } from "@/components/store/product/product-view";
import { SITE_URL, STORE_NAME } from "@/lib/config";
import {
  getPopularProductSlugs,
  getProductBySlug,
  getRelatedProducts,
  type ProductDetail,
} from "@/server/catalog";
import { getProductReviews } from "@/server/reviews-cache";
import type { ProductReviews as Reviews } from "@/server/reviews";

// Popular products are prerendered at build time; the rest render on first visit.
export async function generateStaticParams() {
  const slugs = await getPopularProductSlugs(50);
  return slugs.length ? slugs.map((slug) => ({ slug })) : [{ slug: "__none__" }];
}

export async function generateMetadata({ params }: PageProps<"/p/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return { title: "Product not found" };
  const description =
    product.description.slice(0, 160) || `Buy ${product.name} online at ${STORE_NAME}.`;
  const image = product.images[0];
  return {
    title: product.name,
    description,
    alternates: { canonical: `/p/${product.slug}` },
    openGraph: {
      title: product.name,
      description,
      type: "website",
      ...(image && { images: [{ url: image.url, alt: image.alt || product.name }] }),
    },
  };
}

export default function ProductPage({ params }: PageProps<"/p/[slug]">) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Suspense fallback={<ProductSkeleton />}>
        <ProductContent params={params} />
      </Suspense>
    </div>
  );
}

async function ProductContent({ params }: Pick<PageProps<"/p/[slug]">, "params">) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  const reviews = await getProductReviews(product.id);

  const crumbs = [{ label: "Home", href: "/" }];
  if (product.category?.parent) {
    crumbs.push({
      label: product.category.parent.name,
      href: `/c/${product.category.parent.slug}`,
    });
  }
  if (product.category) {
    crumbs.push({ label: product.category.name, href: `/c/${product.category.slug}` });
  }

  const details = [
    { label: "Material", value: product.material },
    { label: "Fit", value: product.fit },
    { label: "Care", value: product.careInstructions },
  ].filter((d): d is { label: string; value: string } => Boolean(d.value));

  return (
    <>
      <script
        type="application/ld+json"
        // Escape "<" so the JSON can't close the script tag.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(productJsonLd(product, reviews)).replace(/</g, "\\u003c"),
        }}
      />
      <Breadcrumbs items={[...crumbs, { label: product.name }]} />

      <div className="mt-6">
        <ProductView
          product={{
            id: product.id,
            name: product.name,
            brand: product.brand,
            variants: product.variants,
            images: product.images,
            sizeChart: product.sizeChart,
          }}
        />
      </div>
      <div className="mt-6 md:ml-auto md:w-1/2 md:pl-4">
        <DeliveryCheck />
      </div>

      <section className="mt-12 grid gap-8 border-t pt-8 lg:grid-cols-2" aria-label="Product details">
        {product.description && (
          <div>
            <h2 className="text-lg font-semibold">Description</h2>
            <p className="mt-2 whitespace-pre-line text-muted-foreground">{product.description}</p>
          </div>
        )}
        {details.length > 0 && (
          <div>
            <h2 className="text-lg font-semibold">Details</h2>
            <dl className="mt-2 grid grid-cols-[6rem_1fr] gap-x-4 gap-y-2 text-sm">
              {details.map((d) => (
                <div key={d.label} className="contents">
                  <dt className="text-muted-foreground">{d.label}</dt>
                  <dd>{d.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </section>

      <ProductReviews reviews={reviews} />

      <Suspense>
        <RelatedProducts productId={product.id} categoryId={product.categoryId} />
      </Suspense>
    </>
  );
}

async function RelatedProducts({
  productId,
  categoryId,
}: {
  productId: string;
  categoryId: string | null;
}) {
  const related = await getRelatedProducts(productId, categoryId);
  if (related.length === 0) return null;
  return (
    <section className="mt-16" aria-labelledby="related-heading">
      <h2 id="related-heading" className="text-xl font-semibold tracking-tight">
        You may also like
      </h2>
      <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
        {related.map((p) => (
          <li key={p.id}>
            <ProductCard product={p} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** schema.org Product data, so search engines can show price and stock. */
function productJsonLd(product: ProductDetail, reviews: Reviews) {
  const prices = product.variants.map((v) => v.pricePaise / 100);
  const inStock = product.variants.some((v) => v.stock > 0);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description || undefined,
    image: product.images.map((img) => new URL(img.url, SITE_URL).toString()),
    sku: product.variants[0]?.sku,
    ...(product.brand && { brand: { "@type": "Brand", name: product.brand } }),
    ...(reviews.average !== null && {
      aggregateRating: { "@type": "AggregateRating", ratingValue: reviews.average, reviewCount: reviews.count },
    }),
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "INR",
      lowPrice: Math.min(...prices),
      highPrice: Math.max(...prices),
      offerCount: product.variants.length,
      availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: new URL(`/p/${product.slug}`, SITE_URL).toString(),
    },
  };
}

function ProductSkeleton() {
  return (
    <div className="animate-pulse" aria-busy>
      <div className="h-4 w-48 rounded bg-muted" />
      <div className="mt-6 grid gap-8 lg:grid-cols-2 lg:gap-12">
        <div className="aspect-[3/4] rounded-lg bg-muted" />
        <div className="flex flex-col gap-4">
          <div className="h-8 w-3/4 rounded bg-muted" />
          <div className="h-7 w-1/3 rounded bg-muted" />
          <div className="mt-4 h-10 w-2/3 rounded bg-muted" />
          <div className="h-11 w-full rounded bg-muted" />
          <div className="mt-4 h-12 w-full rounded bg-muted" />
        </div>
      </div>
      <span className="sr-only">Loading product…</span>
    </div>
  );
}
