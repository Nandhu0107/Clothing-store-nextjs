// Product listing filters, read from and written to the URL, e.g.
//   /c/men-t-shirts?size=M&size=L&color=Black&min=500&max=1500&sort=price-asc&page=2
// Prices in the URL are whole rupees; everything else uses paise.

export const SORT_OPTIONS = [
  { value: "new", label: "Newest" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
] as const;

export type SortValue = (typeof SORT_OPTIONS)[number]["value"];

export type ListingFilters = {
  sizes: string[];
  colors: string[];
  minPricePaise: number | null;
  maxPricePaise: number | null;
  sort: SortValue;
  page: number;
};

export type SearchParamsRecord = Record<string, string | string[] | undefined>;

export const PAGE_SIZE = 24;
const MAX_FILTER_VALUES = 20;

function all(value: string | string[] | undefined): string[] {
  const list = Array.isArray(value) ? value : value === undefined ? [] : [value];
  const cleaned = list.map((v) => v.trim()).filter((v) => v && v.length <= 40);
  return [...new Set(cleaned)].sort().slice(0, MAX_FILTER_VALUES);
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function rupees(value: string | string[] | undefined): number | null {
  const raw = first(value);
  if (!raw || !/^\d{1,7}$/.test(raw)) return null;
  return Number(raw) * 100;
}

/** Turns raw search params into safe, normalised filters. */
export function parseListingFilters(params: SearchParamsRecord): ListingFilters {
  const sortRaw = first(params.sort);
  const sort = SORT_OPTIONS.some((o) => o.value === sortRaw)
    ? (sortRaw as SortValue)
    : "new";

  let minPricePaise = rupees(params.min);
  let maxPricePaise = rupees(params.max);
  if (minPricePaise !== null && maxPricePaise !== null && minPricePaise > maxPricePaise) {
    [minPricePaise, maxPricePaise] = [maxPricePaise, minPricePaise];
  }

  const pageRaw = Number(first(params.page));
  const page = Number.isInteger(pageRaw) && pageRaw >= 1 && pageRaw <= 1000 ? pageRaw : 1;

  return {
    sizes: all(params.size),
    colors: all(params.color),
    minPricePaise,
    maxPricePaise,
    sort,
    page,
  };
}

export function hasActiveFilters(f: ListingFilters): boolean {
  return (
    f.sizes.length > 0 ||
    f.colors.length > 0 ||
    f.minPricePaise !== null ||
    f.maxPricePaise !== null
  );
}

/**
 * Builds a listing URL. `extra` keeps unrelated params such as `q` for search.
 * Changing any filter resets to page 1 unless `page` is given.
 */
export function listingHref(
  basePath: string,
  filters: ListingFilters,
  changes: Partial<ListingFilters> = {},
  extra: Record<string, string> = {},
): string {
  const next: ListingFilters = {
    ...filters,
    page: 1,
    ...changes,
  };
  const qs = new URLSearchParams(extra);
  for (const size of next.sizes) qs.append("size", size);
  for (const color of next.colors) qs.append("color", color);
  if (next.minPricePaise !== null) qs.set("min", String(Math.floor(next.minPricePaise / 100)));
  if (next.maxPricePaise !== null) qs.set("max", String(Math.ceil(next.maxPricePaise / 100)));
  if (next.sort !== "new") qs.set("sort", next.sort);
  if (next.page > 1) qs.set("page", String(next.page));
  const query = qs.toString();
  return query ? `${basePath}?${query}` : basePath;
}

export function toggle(list: string[], value: string): string[] {
  return list.includes(value)
    ? list.filter((v) => v !== value)
    : [...list, value].sort();
}

/** Splits a search box value into up to 6 terms of 2+ characters. */
export function searchTerms(q: string | undefined): string[] {
  if (!q) return [];
  return [
    ...new Set(
      q
        .toLowerCase()
        .split(/\s+/)
        .map((t) => t.replace(/[^\p{L}\p{N}-]/gu, ""))
        .filter((t) => t.length >= 2),
    ),
  ].slice(0, 6);
}
