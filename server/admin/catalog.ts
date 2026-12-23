import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

// Admin-side catalogue reads. Callers must have checked requireAdmin().

export async function listCategoriesForAdmin() {
  const categories = await db.category.findMany({
    orderBy: [{ position: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      parentId: true,
      position: true,
      isActive: true,
      _count: { select: { products: true } },
    },
  });
  const top = categories.filter((c) => !c.parentId);
  return top.map((parent) => ({
    ...parent,
    children: categories.filter((c) => c.parentId === parent.id),
  }));
}

export function getCategoryForAdmin(id: string) {
  return db.category.findUnique({
    where: { id },
    include: { _count: { select: { products: true, children: true } } },
  });
}

export function listCollectionsForAdmin() {
  return db.collection.findMany({
    orderBy: [{ position: "asc" }, { name: "asc" }],
    include: { _count: { select: { products: true } } },
  });
}

export function getCollectionForAdmin(id: string) {
  return db.collection.findUnique({
    where: { id },
    include: { _count: { select: { products: true } } },
  });
}

export function listSizeChartsForAdmin() {
  return db.sizeChart.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { products: true } } },
  });
}

export function getSizeChartForAdmin(id: string) {
  return db.sizeChart.findUnique({
    where: { id },
    include: { _count: { select: { products: true } } },
  });
}

/** Dropdown/checkbox options for the product editor. */
export async function getProductEditorOptions() {
  const [categories, collections, sizeCharts] = await Promise.all([
    listCategoriesForAdmin(),
    db.collection.findMany({
      orderBy: [{ position: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
    db.sizeChart.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  return {
    categories: categories.map((parent) => ({
      id: parent.id,
      name: parent.name,
      children: parent.children.map((c) => ({ id: c.id, name: c.name })),
    })),
    collections,
    sizeCharts,
  };
}

export type ProductEditorOptions = Awaited<ReturnType<typeof getProductEditorOptions>>;

export const ADMIN_PAGE_SIZE = 25;

export async function listProductsForAdmin(args: {
  q?: string;
  status?: "DRAFT" | "ACTIVE" | "ARCHIVED";
  page: number;
}) {
  const where: Prisma.ProductWhereInput = {};
  if (args.status) where.status = args.status;
  const q = args.q?.trim();
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { slug: { contains: q, mode: "insensitive" } },
      { variants: { some: { sku: { contains: q, mode: "insensitive" } } } },
    ];
  }

  const [total, products] = await Promise.all([
    db.product.count({ where }),
    db.product.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip: (args.page - 1) * ADMIN_PAGE_SIZE,
      take: ADMIN_PAGE_SIZE,
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        minPricePaise: true,
        updatedAt: true,
        category: { select: { name: true } },
        images: { orderBy: { position: "asc" }, take: 1, select: { url: true } },
        variants: { select: { stock: true, isActive: true } },
      },
    }),
  ]);

  return {
    total,
    pageCount: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)),
    products: products.map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      status: p.status,
      minPricePaise: p.minPricePaise,
      updatedAt: p.updatedAt,
      categoryName: p.category?.name ?? null,
      imageUrl: p.images[0]?.url ?? null,
      variantCount: p.variants.filter((v) => v.isActive).length,
      stock: p.variants.reduce((sum, v) => sum + (v.isActive ? v.stock : 0), 0),
    })),
  };
}

export async function getProductForEditor(id: string) {
  const product = await db.product.findUnique({
    where: { id },
    include: {
      collections: { select: { id: true } },
      variants: { orderBy: [{ color: "asc" }, { position: "asc" }] },
      images: { orderBy: { position: "asc" } },
      _count: { select: { variants: true } },
    },
  });
  if (!product) return null;
  const orderedVariants = await db.orderItem.count({
    where: { variant: { productId: id } },
  });
  return { ...product, hasOrders: orderedVariants > 0 };
}

export type ProductForEditor = NonNullable<Awaited<ReturnType<typeof getProductForEditor>>>;
