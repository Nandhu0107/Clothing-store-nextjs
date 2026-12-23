import { describe, expect, it } from "vitest";
import {
  hasActiveFilters,
  listingHref,
  parseListingFilters,
  searchTerms,
  toggle,
} from "@/lib/catalog/listing";
import { productOrderBy, productWhere } from "@/lib/catalog/where";

describe("parseListingFilters", () => {
  it("returns defaults for empty params", () => {
    const f = parseListingFilters({});
    expect(f).toEqual({
      sizes: [],
      colors: [],
      minPricePaise: null,
      maxPricePaise: null,
      sort: "new",
      page: 1,
    });
    expect(hasActiveFilters(f)).toBe(false);
  });

  it("reads repeated params, rupee prices and sort", () => {
    const f = parseListingFilters({
      size: ["M", "L", "M", " "],
      color: "Black",
      min: "500",
      max: "1500",
      sort: "price-asc",
      page: "3",
    });
    expect(f).toEqual({
      sizes: ["L", "M"],
      colors: ["Black"],
      minPricePaise: 50000,
      maxPricePaise: 150000,
      sort: "price-asc",
      page: 3,
    });
    expect(hasActiveFilters(f)).toBe(true);
  });

  it("rejects junk and swaps a reversed price range", () => {
    const f = parseListingFilters({
      min: "2000",
      max: "100",
      sort: "popular; drop table",
      page: "-4",
      color: "x".repeat(41),
    });
    expect(f.minPricePaise).toBe(10000);
    expect(f.maxPricePaise).toBe(200000);
    expect(f.sort).toBe("new");
    expect(f.page).toBe(1);
    expect(f.colors).toEqual([]);
    expect(parseListingFilters({ min: "1e9", max: "12.5" }).minPricePaise).toBeNull();
  });
});

describe("listingHref", () => {
  const base = parseListingFilters({ size: "M", sort: "price-desc", page: "4" });

  it("round-trips filters and resets the page when a filter changes", () => {
    const href = listingHref("/c/men", base, { colors: ["Navy"] });
    expect(href).toBe("/c/men?size=M&color=Navy&sort=price-desc");
    const sp = Object.fromEntries(new URL(href, "http://x").searchParams);
    expect(parseListingFilters(sp).colors).toEqual(["Navy"]);
  });

  it("keeps the page when asked and extra params first", () => {
    expect(listingHref("/search", base, { page: 5 }, { q: "linen shirt" })).toBe(
      "/search?q=linen+shirt&size=M&sort=price-desc&page=5",
    );
  });

  it("returns the bare path when nothing is set", () => {
    expect(listingHref("/shop", parseListingFilters({}))).toBe("/shop");
  });
});

describe("toggle and searchTerms", () => {
  it("toggles values in sorted order", () => {
    expect(toggle(["M"], "L")).toEqual(["L", "M"]);
    expect(toggle(["L", "M"], "M")).toEqual(["L"]);
  });

  it("splits search input into clean terms", () => {
    expect(searchTerms("  Linen  SHIRT linen a <b> t-shirt ")).toEqual([
      "linen",
      "shirt",
      "t-shirt",
    ]);
    expect(searchTerms("")).toEqual([]);
    expect(searchTerms("a b c d e f g h i j k l m n o p q r s t u v w x y z")).toEqual([]);
    expect(searchTerms("one two three four five six seven")).toHaveLength(6);
  });
});

describe("productWhere", () => {
  it("only lists active products with an active matching variant", () => {
    const where = productWhere(
      { categoryIds: ["c1", "c2"], terms: ["linen"] },
      parseListingFilters({ size: "M", min: "500" }),
    );
    expect(where.status).toBe("ACTIVE");
    expect(where.categoryId).toEqual({ in: ["c1", "c2"] });
    expect(where.variants).toEqual({
      some: { isActive: true, size: { in: ["M"] }, pricePaise: { gte: 50000 } },
    });
    expect(Array.isArray(where.AND) && where.AND).toHaveLength(1);
  });

  it("scopes collections to active ones", () => {
    expect(productWhere({ collectionSlug: "bestsellers" }).collections).toEqual({
      some: { slug: "bestsellers", isActive: true },
    });
  });

  it("sorts by stored lowest price", () => {
    expect(productOrderBy("price-asc")[0]).toEqual({ minPricePaise: "asc" });
    expect(productOrderBy("new")[0]).toEqual({ createdAt: "desc" });
  });
});
