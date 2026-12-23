"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import {
  listingHref,
  SORT_OPTIONS,
  type ListingFilters,
  type SortValue,
} from "@/lib/catalog/listing";

export function SortSelect({
  basePath,
  filters,
  extra,
}: {
  basePath: string;
  filters: ListingFilters;
  extra?: Record<string, string>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">Sort by</span>
      <select
        className="h-8 rounded-md border bg-background px-2 text-sm disabled:opacity-60"
        value={filters.sort}
        disabled={pending}
        onChange={(event) => {
          const sort = event.target.value as SortValue;
          startTransition(() => {
            router.push(listingHref(basePath, filters, { sort }, extra), { scroll: false });
          });
        }}
      >
        {SORT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
