import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { PAGE_SIZE, type ListingFilters } from "@/lib/catalog/listing";
import { sortSizes } from "@/lib/catalog/sizes";
import { productOrderBy, productWhere, type ListingScope } from "@/lib/catalog/where";
import { productStockTag } from "@/server/stock-cache";

// Storefront catalogue reads. These are cached and shared by every visitor;
// admin edits call updateTag(CATALOG_TAG) to refresh them.

export const CATALOG_TAG = "catalog";

function catalogCache() {
  cacheLife("hours");
  cacheTag(CATALOG_TAG);
}

// ── Navigation ─────────────────────────────────────────────────────────────

export type NavCategory = {
  id: string;
  name: string;
  slug: string;
  /** imageUrl: the category's own image, else a photo of its newest active product. */
  children: { id: string; name: string; slug: string; imageUrl: string | null }[];
};

/** Top-level categories with their sub-categories, for the header menu and home page. */
export async function getNavCategories(): Promise<NavCategory[]> {
  "use cache";
  catalogCache();

  const parents = await db.category.findMany({
    where: { parentId: null, isActive: true },
    orderBy: [{ position: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      children: {
        where: { isActive: true },
        orderBy: [{ position: "asc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          slug: true,
          imageUrl: true,
          products: {
            where: { status: "ACTIVE", images: { some: {} } },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { images: { orderBy: { position: "asc" }, take: 1, select: { url: true } } },
          },
        },
      },
    },
  });
  return parents.map((parent) => ({
    ...parent,
    children: parent.children.map(({ products, imageUrl, ...child }) => ({
      ...child,
      imageUrl: imageUrl ?? products[0]?.images[0]?.url ?? null,
    })),
  }));
}

// ── Product cards ──────────────────────────────────────────────────────────

export type ProductCardData = {
  id: string;
  name: string;
  slug: string;
  pricePaise: number;
  mrpPaise: number;
  imageUrl: string | null;
  imageAlt: string;
  colors: { name: string; hex: string | null }[];
  inStock: boolean;
};

export const cardSelect = {
  id: true,
  name: true,
  slug: true,
  images: {
    orderBy: { position: "asc" },
    take: 1,
    select: { url: true, alt: true },
  },
  variants: {
    where: { isActive: true },
    orderBy: [{ color: "asc" }, { position: "asc" }],
    select: { color: true, colorHex: true, pricePaise: true, mrpPaise: true, stock: true },
  },
} satisfies Prisma.ProductSelect;

export type CardRow = Prisma.ProductGetPayload<{ select: typeof cardSelect }>;

export function toCard(p: CardRow): ProductCardData | null {
  if (p.variants.length === 0) return null;
  // Show the lowest price, paired with that variant's MRP.
  const cheapest = p.variants.reduce((min, v) => (v.pricePaise < min.pricePaise ? v : min));
  const colors = new Map<string, string | null>();
  for (const v of p.variants) if (!colors.has(v.color)) colors.set(v.color, v.colorHex);
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    pricePaise: cheapest.pricePaise,
    mrpPaise: cheapest.mrpPaise,
    imageUrl: p.images[0]?.url ?? null,
    imageAlt: p.images[0]?.alt || p.name,
    colors: [...colors].map(([name, hex]) => ({ name, hex })),
    inStock: p.variants.some((v) => v.stock > 0),
  };
}

export const toCards = (rows: CardRow[]) =>
  rows.map(toCard).filter((c): c is ProductCardData => c !== null);

/** Newest active products, shaped for product cards. */
export async function getNewArrivals(limit = 8): Promise<ProductCardData[]> {
  "use cache";
  catalogCache();
  const rows = await db.product.findMany({
    where: productWhere({}),
    orderBy: productOrderBy("new"),
    take: limit,
    select: cardSelect,
  });
  return toCards(rows);
}

// ── Categories and collections ─────────────────────────────────────────────

export async function getCategoryBySlug(slug: string) {
  "use cache";
  catalogCache();
  const category = await db.category.findFirst({
    where: { slug, isActive: true },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      parent: { select: { name: true, slug: true } },
      children: {
        where: { isActive: true },
        orderBy: [{ position: "asc" }, { name: "asc" }],
        select: { id: true, name: true, slug: true },
      },
    },
  });
  if (!category) return null;
  return {
    ...category,
    // The category itself plus its sub-categories.
    categoryIds: [category.id, ...category.children.map((c) => c.id)],
  };
}

export async function getCollectionBySlug(slug: string) {
  "use cache";
  catalogCache();
  return db.collection.findFirst({
    where: { slug, isActive: true },
    select: { id: true, name: true, slug: true, description: true },
  });
}

// ── Listings ───────────────────────────────────────────────────────────────

export type ListingResult = {
  items: ProductCardData[];
  total: number;
  page: number;
  pageCount: number;
};

export async function listProducts(
  scope: ListingScope,
  filters: ListingFilters,
): Promise<ListingResult> {
  "use cache";
  catalogCache();
  const where = productWhere(scope, filters);
  const [total, rows] = await Promise.all([
    db.product.count({ where }),
    db.product.findMany({
      where,
      orderBy: productOrderBy(filters.sort),
      skip: (filters.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: cardSelect,
    }),
  ]);
  return {
    items: toCards(rows),
    total,
    page: filters.page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export type ListingFacets = {
  sizes: string[];
  colors: { name: string; hex: string | null }[];
};

/** Sizes and colours available in a listing, for the filter panel. */
export async function getListingFacets(scope: ListingScope): Promise<ListingFacets> {
  "use cache";
  catalogCache();
  const variants = await db.productVariant.findMany({
    where: { isActive: true, product: productWhere(scope) },
    distinct: ["size", "color"],
    select: { size: true, color: true, colorHex: true },
  });
  const colors = new Map<string, string | null>();
  for (const v of variants) if (!colors.has(v.color)) colors.set(v.color, v.colorHex);
  return {
    sizes: sortSizes([...new Set(variants.map((v) => v.size))]),
    colors: [...colors]
      .map(([name, hex]) => ({ name, hex }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

// ── Product page ───────────────────────────────────────────────────────────

export async function getProductBySlug(slug: string) {
  "use cache";
  catalogCache();
  const product = await db.product.findFirst({
    where: { slug, status: "ACTIVE" },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      brand: true,
      material: true,
      careInstructions: true,
      fit: true,
      categoryId: true,
      category: {
        select: { name: true, slug: true, parent: { select: { name: true, slug: true } } },
      },
      sizeChart: { select: { name: true, data: true } },
      images: {
        orderBy: { position: "asc" },
        select: { id: true, url: true, alt: true, color: true, width: true, height: true },
      },
      variants: {
        where: { isActive: true },
        orderBy: [{ position: "asc" }, { color: "asc" }],
        select: {
          id: true,
          sku: true,
          size: true,
          color: true,
          colorHex: true,
          pricePaise: true,
          mrpPaise: true,
          stock: true,
        },
      },
    },
  });
  if (!product || product.variants.length === 0) return null;
  // Expired whenever this product's stock changes (server/stock-cache.ts).
  cacheTag(productStockTag(product.id));
  return {
    ...product,
    sizeChart: product.sizeChart
      ? {
          name: product.sizeChart.name,
          ...(product.sizeChart.data as { columns: string[]; rows: string[][] }),
        }
      : null,
  };
}

export type ProductDetail = NonNullable<Awaited<ReturnType<typeof getProductBySlug>>>;

export async function getRelatedProducts(
  productId: string,
  categoryId: string | null,
  limit = 4,
): Promise<ProductCardData[]> {
  "use cache";
  catalogCache();
  if (!categoryId) return [];
  const rows = await db.product.findMany({
    where: { ...productWhere({ categoryIds: [categoryId] }), id: { not: productId } },
    orderBy: productOrderBy("new"),
    take: limit,
    select: cardSelect,
  });
  return toCards(rows);
}

// ── Static params (prerendered at build time) ──────────────────────────────

export async function getPopularProductSlugs(limit = 50): Promise<string[]> {
  "use cache";
  catalogCache();
  const rows = await db.product.findMany({
    where: productWhere({}),
    orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
    take: limit,
    select: { slug: true },
  });
  return rows.map((r) => r.slug);
}

export async function getCategorySlugs(): Promise<string[]> {
  "use cache";
  catalogCache();
  const rows = await db.category.findMany({
    where: { isActive: true },
    select: { slug: true },
  });
  return rows.map((r) => r.slug);
}

export async function getCollectionSlugs(): Promise<string[]> {
  "use cache";
  catalogCache();
  const rows = await db.collection.findMany({
    where: { isActive: true },
    select: { slug: true },
  });
  return rows.map((r) => r.slug);
}
