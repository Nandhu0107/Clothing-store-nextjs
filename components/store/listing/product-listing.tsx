import Link from "next/link";
import { ProductCard } from "@/components/store/product-card";
import {
  hasActiveFilters,
  listingHref,
  parseListingFilters,
  type SearchParamsRecord,
} from "@/lib/catalog/listing";
import type { ListingScope } from "@/lib/catalog/where";
import { getListingFacets, listProducts } from "@/server/catalog";
import { ListingFilters } from "./listing-filters";
import { MobileFilters } from "./mobile-filters";
import { Pagination } from "./pagination";
import { SortSelect } from "./sort-select";

/**
 * Filterable product grid. Reads search params, so render it inside
 * <Suspense> (see ListingSkeleton).
 */
export async function ProductListing({
  scope,
  basePath,
  searchParams,
  extra,
}: {
  scope: ListingScope;
  basePath: string;
  searchParams: Promise<SearchParamsRecord>;
  extra?: Record<string, string>;
}) {
  const filters = parseListingFilters(await searchParams);
  const [result, facets] = await Promise.all([
    listProducts(scope, filters),
    getListingFacets(scope),
  ]);
  const activeCount =
    filters.sizes.length +
    filters.colors.length +
    (filters.minPricePaise !== null || filters.maxPricePaise !== null ? 1 : 0);

  const filterPanel = (idPrefix: string) => (
    <ListingFilters
      basePath={basePath}
      filters={filters}
      facets={facets}
      extra={extra}
      idPrefix={idPrefix}
    />
  );

  return (
    <div className="grid gap-8 lg:grid-cols-[14rem_1fr]">
      <aside aria-label="Filters" className="hidden lg:block">
        {filterPanel("filters")}
      </aside>

      <div>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <MobileFilters activeCount={activeCount}>{filterPanel("mobile-filters")}</MobileFilters>
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {result.total} {result.total === 1 ? "product" : "products"}
            </p>
          </div>
          <SortSelect basePath={basePath} filters={filters} extra={extra} />
        </div>

        {result.items.length > 0 ? (
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3">
            {result.items.map((product, index) => (
              <li key={product.id}>
                <ProductCard product={product} eager={index < 3} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="rounded-lg border border-dashed p-10 text-center">
            <p className="font-medium">No products match.</p>
            {result.total > 0 ? (
              <Link
                href={listingHref(basePath, filters, { page: 1 }, extra)}
                className="mt-2 inline-block text-sm underline underline-offset-4"
              >
                Go to page 1
              </Link>
            ) : hasActiveFilters(filters) ? (
              <Link
                href={listingHref(
                  basePath,
                  filters,
                  { sizes: [], colors: [], minPricePaise: null, maxPricePaise: null },
                  extra,
                )}
                className="mt-2 inline-block text-sm underline underline-offset-4"
              >
                Clear filters
              </Link>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                New styles are added often — check back soon.
              </p>
            )}
          </div>
        )}

        <Pagination
          basePath={basePath}
          filters={filters}
          pageCount={result.pageCount}
          extra={extra}
        />
      </div>
    </div>
  );
}

export function ListingSkeleton() {
  return (
    <div className="grid animate-pulse gap-8 lg:grid-cols-[14rem_1fr]" aria-busy>
      <div className="hidden flex-col gap-4 lg:flex">
        <div className="h-5 w-16 rounded bg-muted" />
        <div className="h-24 rounded bg-muted" />
        <div className="h-5 w-16 rounded bg-muted" />
        <div className="h-32 rounded bg-muted" />
      </div>
      <div>
        <div className="mb-6 h-8 w-full rounded bg-muted" />
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex flex-col gap-3">
              <div className="aspect-[3/4] rounded-lg bg-muted" />
              <div className="h-4 w-3/4 rounded bg-muted" />
              <div className="h-4 w-1/3 rounded bg-muted" />
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">Loading products…</span>
    </div>
  );
}
