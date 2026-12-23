import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { listingHref, type ListingFilters } from "@/lib/catalog/listing";
import { cn } from "@/lib/utils";

/** Page numbers to show: first, last, current ±1, with gaps as null. */
function pageWindow(page: number, pageCount: number): (number | null)[] {
  const pages = new Set([1, pageCount, page - 1, page, page + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= pageCount).sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1]! > 1) out.push(null);
    out.push(p);
  });
  return out;
}

export function Pagination({
  basePath,
  filters,
  pageCount,
  extra,
}: {
  basePath: string;
  filters: ListingFilters;
  pageCount: number;
  extra?: Record<string, string>;
}) {
  if (pageCount <= 1) return null;
  const { page } = filters;
  const href = (p: number) => listingHref(basePath, filters, { page: p }, extra);
  const itemClass =
    "flex size-9 items-center justify-center rounded-md border text-sm hover:bg-muted";

  return (
    <nav aria-label="Pages" className="mt-12 flex items-center justify-center gap-1">
      {page > 1 ? (
        <Link href={href(page - 1)} className={itemClass} aria-label="Previous page">
          <ChevronLeftIcon className="size-4" />
        </Link>
      ) : (
        <span className={cn(itemClass, "pointer-events-none opacity-40")} aria-hidden>
          <ChevronLeftIcon className="size-4" />
        </span>
      )}
      {pageWindow(page, pageCount).map((p, i) =>
        p === null ? (
          <span key={`gap-${i}`} className="px-1 text-muted-foreground" aria-hidden>
            …
          </span>
        ) : (
          <Link
            key={p}
            href={href(p)}
            aria-current={p === page ? "page" : undefined}
            className={cn(
              itemClass,
              p === page && "border-foreground bg-foreground text-background hover:bg-foreground",
            )}
          >
            {p}
          </Link>
        ),
      )}
      {page < pageCount ? (
        <Link href={href(page + 1)} className={itemClass} aria-label="Next page">
          <ChevronRightIcon className="size-4" />
        </Link>
      ) : (
        <span className={cn(itemClass, "pointer-events-none opacity-40")} aria-hidden>
          <ChevronRightIcon className="size-4" />
        </span>
      )}
    </nav>
  );
}
