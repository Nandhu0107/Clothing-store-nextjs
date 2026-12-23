import Form from "next/form";
import Link from "next/link";
import { CheckIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  hasActiveFilters,
  listingHref,
  toggle,
  type ListingFilters as Filters,
} from "@/lib/catalog/listing";
import { cn } from "@/lib/utils";
import type { ListingFacets } from "@/server/catalog";

type Props = {
  basePath: string;
  filters: Filters;
  facets: ListingFacets;
  /** Params to keep on every link, e.g. { q: "shirt" } on the search page. */
  extra?: Record<string, string>;
  /** Keeps heading ids unique when the panel is rendered twice (desktop + mobile). */
  idPrefix: string;
};

/** Filter panel built from plain links and a GET form, so it works without JavaScript. */
export function ListingFilters({ basePath, filters, facets, extra = {}, idPrefix }: Props) {
  const href = (changes: Partial<Filters>) => listingHref(basePath, filters, changes, extra);

  return (
    <div className="flex flex-col gap-8">
      {hasActiveFilters(filters) && (
        <Link
          href={href({ sizes: [], colors: [], minPricePaise: null, maxPricePaise: null })}
          className="text-sm font-medium underline underline-offset-4"
          scroll={false}
        >
          Clear all filters
        </Link>
      )}

      {facets.sizes.length > 0 && (
        <section aria-labelledby={`${idPrefix}-size`}>
          <h3 id={`${idPrefix}-size`} className="mb-3 text-sm font-medium">Size</h3>
          <ul className="flex flex-wrap gap-2">
            {facets.sizes.map((size) => {
              const active = filters.sizes.includes(size);
              return (
                <li key={size}>
                  <Link
                    href={href({ sizes: toggle(filters.sizes, size) })}
                    scroll={false}
                    aria-pressed={active}
                    role="button"
                    className={cn(
                      "flex h-9 min-w-11 items-center justify-center rounded-md border px-3 text-sm transition-colors",
                      active
                        ? "border-foreground bg-foreground text-background"
                        : "bg-card hover:border-foreground",
                    )}
                  >
                    {size}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {facets.colors.length > 0 && (
        <section aria-labelledby={`${idPrefix}-colour`}>
          <h3 id={`${idPrefix}-colour`} className="mb-3 text-sm font-medium">Colour</h3>
          <ul className="flex flex-col gap-1">
            {facets.colors.map((color) => {
              const active = filters.colors.includes(color.name);
              return (
                <li key={color.name}>
                  <Link
                    href={href({ colors: toggle(filters.colors, color.name) })}
                    scroll={false}
                    aria-pressed={active}
                    role="button"
                    className="flex items-center gap-3 rounded-md px-1 py-1.5 text-sm hover:bg-muted"
                  >
                    <span
                      className={cn(
                        "relative flex size-5 items-center justify-center rounded-full border",
                        active && "ring-2 ring-foreground ring-offset-2 ring-offset-background",
                      )}
                      style={{ backgroundColor: color.hex ?? undefined }}
                    >
                      {active && (
                        <CheckIcon className="size-3 text-white mix-blend-difference" />
                      )}
                    </span>
                    <span className={cn(active && "font-medium")}>{color.name}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section aria-labelledby={`${idPrefix}-price`}>
        <h3 id={`${idPrefix}-price`} className="mb-3 text-sm font-medium">Price (₹)</h3>
        <Form action={basePath} scroll={false} className="flex flex-col gap-2">
          {Object.entries(extra).map(([key, value]) => (
            <input key={key} type="hidden" name={key} value={value} />
          ))}
          {filters.sizes.map((size) => (
            <input key={`s-${size}`} type="hidden" name="size" value={size} />
          ))}
          {filters.colors.map((color) => (
            <input key={`c-${color}`} type="hidden" name="color" value={color} />
          ))}
          {filters.sort !== "new" && <input type="hidden" name="sort" value={filters.sort} />}
          <div className="flex items-center gap-2">
            <Input
              name="min"
              type="number"
              inputMode="numeric"
              min={0}
              placeholder="Min"
              aria-label="Minimum price in rupees"
              defaultValue={filters.minPricePaise !== null ? filters.minPricePaise / 100 : ""}
            />
            <span aria-hidden className="text-muted-foreground">–</span>
            <Input
              name="max"
              type="number"
              inputMode="numeric"
              min={0}
              placeholder="Max"
              aria-label="Maximum price in rupees"
              defaultValue={filters.maxPricePaise !== null ? filters.maxPricePaise / 100 : ""}
            />
          </div>
          <Button type="submit" variant="outline" size="sm">
            Apply
          </Button>
        </Form>
      </section>
    </div>
  );
}
