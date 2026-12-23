import type { MetadataRoute } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { SITE_URL } from "@/lib/config";
import { db } from "@/lib/db";
import { POLICY_LINKS } from "@/lib/policies";
import { CATALOG_TAG } from "@/server/catalog";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAG);
  const url = (path: string) => new URL(path, SITE_URL).toString();
  const [products, categories, collections] = await Promise.all([
    db.product.findMany({ where: { status: "ACTIVE" }, select: { slug: true, updatedAt: true } }),
    db.category.findMany({ where: { isActive: true }, select: { slug: true, updatedAt: true } }),
    db.collection.findMany({ where: { isActive: true }, select: { slug: true, updatedAt: true } }),
  ]);
  return [
    { url: url("/"), changeFrequency: "daily", priority: 1 },
    { url: url("/shop"), changeFrequency: "daily", priority: 0.9 },
    ...categories.map((c) => ({ url: url(`/c/${c.slug}`), lastModified: c.updatedAt, priority: 0.8 })),
    ...collections.map((c) => ({ url: url(`/collections/${c.slug}`), lastModified: c.updatedAt, priority: 0.7 })),
    ...products.map((p) => ({ url: url(`/p/${p.slug}`), lastModified: p.updatedAt, priority: 0.7 })),
    ...POLICY_LINKS.map((p) => ({ url: url(`/policies/${p.slug}`), changeFrequency: "yearly" as const, priority: 0.2 })),
  ];
}
