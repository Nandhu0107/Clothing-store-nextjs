import type { Prisma } from "@/generated/prisma/client";
import type { ListingFilters } from "./listing";

export type ListingScope = {
  /** Category and all its sub-categories. */
  categoryIds?: string[];
  collectionSlug?: string;
  /** Search terms; every term must match somewhere. */
  terms?: string[];
};

/** Prisma filter for active, purchasable products in a listing. */
export function productWhere(
  scope: ListingScope,
  filters?: Pick<ListingFilters, "sizes" | "colors" | "minPricePaise" | "maxPricePaise">,
): Prisma.ProductWhereInput {
  const variant: Prisma.ProductVariantWhereInput = { isActive: true };
  if (filters?.sizes.length) variant.size = { in: filters.sizes };
  if (filters?.colors.length) variant.color = { in: filters.colors };
  if (filters && (filters.minPricePaise !== null || filters.maxPricePaise !== null)) {
    variant.pricePaise = {
      ...(filters.minPricePaise !== null && { gte: filters.minPricePaise }),
      ...(filters.maxPricePaise !== null && { lte: filters.maxPricePaise }),
    };
  }

  const where: Prisma.ProductWhereInput = {
    status: "ACTIVE",
    variants: { some: variant },
  };
  if (scope.categoryIds) where.categoryId = { in: scope.categoryIds };
  if (scope.collectionSlug) {
    where.collections = { some: { slug: scope.collectionSlug, isActive: true } };
  }
  if (scope.terms?.length) {
    where.AND = scope.terms.map((term) => ({
      OR: [
        { name: { contains: term, mode: "insensitive" } },
        { description: { contains: term, mode: "insensitive" } },
        { brand: { contains: term, mode: "insensitive" } },
        { material: { contains: term, mode: "insensitive" } },
        { category: { name: { contains: term, mode: "insensitive" } } },
        { variants: { some: { isActive: true, color: { contains: term, mode: "insensitive" } } } },
      ],
    }));
  }
  return where;
}

export function productOrderBy(
  sort: ListingFilters["sort"],
): Prisma.ProductOrderByWithRelationInput[] {
  switch (sort) {
    case "price-asc":
      return [{ minPricePaise: "asc" }, { createdAt: "desc" }];
    case "price-desc":
      return [{ minPricePaise: "desc" }, { createdAt: "desc" }];
    default:
      return [{ createdAt: "desc" }, { id: "asc" }];
  }
}
