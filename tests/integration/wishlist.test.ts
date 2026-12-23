import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  addToWishlist,
  getWishlistCards,
  getWishlistProductIds,
  removeFromWishlist,
} from "@/server/wishlist";
import { createFixtures } from "./fixtures";

let fx: Awaited<ReturnType<typeof createFixtures>>;

beforeAll(async () => {
  fx = await createFixtures();
});

afterAll(async () => {
  await fx.cleanup();
  await db.$disconnect();
});

describe("wishlist", () => {
  it("saves a product once, however often it is added", async () => {
    const userId = await fx.createUser();
    await addToWishlist(userId, fx.product.id);
    await addToWishlist(userId, fx.product.id);
    expect(await getWishlistProductIds(userId)).toEqual([fx.product.id]);
  });

  it("removes a saved product", async () => {
    const userId = await fx.createUser();
    await addToWishlist(userId, fx.product.id);
    await removeFromWishlist(userId, fx.product.id);
    expect(await getWishlistProductIds(userId)).toEqual([]);
  });

  it("lists saved products as cards, hiding ones taken off sale", async () => {
    const userId = await fx.createUser();
    await addToWishlist(userId, fx.product.id);
    expect((await getWishlistCards(userId)).map((c) => c.slug)).toEqual([fx.product.slug]);

    await db.product.update({ where: { id: fx.product.id }, data: { status: "ARCHIVED" } });
    try {
      expect(await getWishlistCards(userId)).toEqual([]);
    } finally {
      await db.product.update({ where: { id: fx.product.id }, data: { status: "ACTIVE" } });
    }
  });

  it("refuses an unknown product", async () => {
    const userId = await fx.createUser();
    await expect(addToWishlist(userId, "nope")).resolves.toEqual({ ok: false });
  });
});
