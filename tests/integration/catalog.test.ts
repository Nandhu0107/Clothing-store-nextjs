import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { getNavCategories } from "@/server/catalog";

// Outside Next.js there is no cache scope to tag.
vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/cache")>()),
  cacheLife: () => {},
  cacheTag: () => {},
}));

const id = randomUUID().slice(0, 8);
const slug = (name: string) => `${name}-${id}`;

beforeAll(async () => {
  const parent = await db.category.create({ data: { name: "Tile Parent", slug: slug("tile-parent") } });
  const withPhoto = await db.category.create({ data: { name: "With Photo", slug: slug("with-photo"), parentId: parent.id } });
  await db.category.create({ data: { name: "No Products", slug: slug("no-products"), parentId: parent.id } });
  const draftOnly = await db.category.create({ data: { name: "Draft Only", slug: slug("draft-only"), parentId: parent.id } });
  await db.category.create({
    data: { name: "Own Image", slug: slug("own-image"), parentId: parent.id, imageUrl: "/media/categories/own.webp" },
  });

  await db.product.create({
    data: {
      name: `Tile Tee ${id}`, slug: slug("tile-tee"), status: "ACTIVE", categoryId: withPhoto.id,
      images: { create: [
        { url: "/media/products/second.webp", position: 1 },
        { url: "/media/products/first.webp", position: 0 },
      ] },
    },
  });
  await db.product.create({
    data: {
      name: `Hidden Tee ${id}`, slug: slug("hidden-tee"), status: "DRAFT", categoryId: draftOnly.id,
      images: { create: [{ url: "/media/products/draft.webp", position: 0 }] },
    },
  });
});

afterAll(async () => {
  await db.product.deleteMany({ where: { slug: { endsWith: `-${id}` } } });
  await db.category.deleteMany({ where: { parent: { slug: slug("tile-parent") } } });
  await db.category.deleteMany({ where: { slug: slug("tile-parent") } });
  await db.$disconnect();
});

async function tiles() {
  const parent = (await getNavCategories()).find((c) => c.slug === slug("tile-parent"));
  if (!parent) throw new Error("test parent category missing");
  return Object.fromEntries(parent.children.map((c) => [c.name, c.imageUrl]));
}

describe("category tiles", () => {
  it("show the first photo of an active product in the category", async () => {
    expect((await tiles())["With Photo"]).toBe("/media/products/first.webp");
  });

  it("have no photo when the category has no products", async () => {
    expect((await tiles())["No Products"]).toBeNull();
  });

  it("never show a draft product's photo", async () => {
    expect((await tiles())["Draft Only"]).toBeNull();
  });

  it("prefer the category's own image", async () => {
    expect((await tiles())["Own Image"]).toBe("/media/categories/own.webp");
  });
});
