import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  addItem,
  getCartSummary,
  mergeGuestCart,
  moveToWishlist,
  removeItem,
  setItemQuantity,
} from "@/server/cart";
import { getWishlistProductIds } from "@/server/wishlist";
import { createFixtures } from "./fixtures";

let fx: Awaited<ReturnType<typeof createFixtures>>;

beforeAll(async () => {
  fx = await createFixtures();
});

afterAll(async () => {
  await fx.cleanup();
  await db.$disconnect();
});

describe("adding to the bag", () => {
  it("creates a guest bag on first add and shows the line", async () => {
    const owner = { guestToken: fx.guestToken() };
    expect((await getCartSummary(owner)).itemCount).toBe(0);

    const result = await addItem(owner, fx.large.id, 2);
    expect(result).toEqual({ ok: true, quantity: 2, limitedBy: null });

    const summary = await getCartSummary(owner);
    expect(summary.itemCount).toBe(2);
    expect(summary.lines[0]).toMatchObject({
      variantId: fx.large.id,
      productSlug: fx.product.slug,
      size: "L",
      color: "Black",
      quantity: 2,
      status: "ok",
    });
    expect(summary.subtotalPaise).toBe(2 * 59900);
  });

  it("adds to an existing line, stopping at the stock left", async () => {
    const owner = { guestToken: fx.guestToken() };
    await addItem(owner, fx.medium.id, 2);
    expect(await addItem(owner, fx.medium.id, 2)).toEqual({
      ok: true,
      quantity: 3,
      limitedBy: "stock",
    });
  });

  it("refuses when every unit left is already in the bag", async () => {
    const owner = { guestToken: fx.guestToken() };
    await addItem(owner, fx.medium.id, 3);
    const result = await addItem(owner, fx.medium.id, 1);
    expect(result.ok).toBe(false);
  });

  it("refuses a sold-out size", async () => {
    const result = await addItem({ guestToken: fx.guestToken() }, fx.soldOut.id, 1);
    expect(result).toEqual({ ok: false, error: "Sorry, this size just sold out." });
  });

  it("refuses an item that is no longer on sale", async () => {
    await db.productVariant.update({ where: { id: fx.large.id }, data: { isActive: false } });
    try {
      const result = await addItem({ guestToken: fx.guestToken() }, fx.large.id, 1);
      expect(result).toEqual({ ok: false, error: "This item is no longer available." });
    } finally {
      await db.productVariant.update({ where: { id: fx.large.id }, data: { isActive: true } });
    }
  });

  it("refuses an unknown item", async () => {
    const result = await addItem({ guestToken: fx.guestToken() }, "nope", 1);
    expect(result.ok).toBe(false);
  });
});

describe("changing the bag", () => {
  it("sets a quantity, capped at the stock left", async () => {
    const owner = { guestToken: fx.guestToken() };
    await addItem(owner, fx.medium.id, 1);
    expect(await setItemQuantity(owner, fx.medium.id, 9)).toEqual({
      ok: true,
      quantity: 3,
      limitedBy: "stock",
    });
  });

  it("removes the line when the quantity is set to 0", async () => {
    const owner = { guestToken: fx.guestToken() };
    await addItem(owner, fx.large.id, 1);
    await setItemQuantity(owner, fx.large.id, 0);
    expect((await getCartSummary(owner)).lines).toHaveLength(0);
  });

  it("removes a line", async () => {
    const owner = { guestToken: fx.guestToken() };
    await addItem(owner, fx.large.id, 1);
    await removeItem(owner, fx.large.id);
    expect((await getCartSummary(owner)).lines).toHaveLength(0);
  });

  it("flags a line whose item sold out after it was added", async () => {
    const owner = { guestToken: fx.guestToken() };
    await addItem(owner, fx.large.id, 1);
    await db.productVariant.update({ where: { id: fx.large.id }, data: { stock: 0 } });
    try {
      const summary = await getCartSummary(owner);
      expect(summary.lines[0]!.status).toBe("sold_out");
      expect(summary.canCheckout).toBe(false);
    } finally {
      await db.productVariant.update({ where: { id: fx.large.id }, data: { stock: 50 } });
    }
  });

  it("keeps one shopper's bag away from another's", async () => {
    const mine = { guestToken: fx.guestToken() };
    const theirs = { guestToken: fx.guestToken() };
    await addItem(mine, fx.large.id, 1);
    await removeItem(theirs, fx.large.id);
    expect((await getCartSummary(mine)).itemCount).toBe(1);
    expect((await getCartSummary(theirs)).itemCount).toBe(0);
  });
});

describe("signing in with a guest bag", () => {
  it("merges guest lines into the account bag and deletes the guest bag", async () => {
    const userId = await fx.createUser();
    const guestToken = fx.guestToken();
    await addItem({ userId }, fx.large.id, 8);
    await addItem({ guestToken }, fx.large.id, 5);
    await addItem({ guestToken }, fx.medium.id, 1);

    await mergeGuestCart(guestToken, userId);

    const summary = await getCartSummary({ userId });
    const qty = Object.fromEntries(summary.lines.map((l) => [l.size, l.quantity]));
    expect(qty).toEqual({ L: 10, M: 1 });
    expect(await db.cart.count({ where: { guestToken } })).toBe(0);
  });

  it("turns the guest bag into the account bag when the account has none", async () => {
    const userId = await fx.createUser();
    const guestToken = fx.guestToken();
    await addItem({ guestToken }, fx.large.id, 2);

    await mergeGuestCart(guestToken, userId);

    expect((await getCartSummary({ userId })).itemCount).toBe(2);
    expect(await db.cart.count({ where: { guestToken } })).toBe(0);
  });

  it("does nothing for an unknown guest token", async () => {
    const userId = await fx.createUser();
    await mergeGuestCart(fx.guestToken(), userId);
    expect((await getCartSummary({ userId })).itemCount).toBe(0);
  });
});

describe("moving a line to the wishlist", () => {
  it("saves the product and takes the line out of the bag", async () => {
    const userId = await fx.createUser();
    await addItem({ userId }, fx.large.id, 1);

    await moveToWishlist(userId, fx.large.id);

    expect((await getCartSummary({ userId })).itemCount).toBe(0);
    expect(await getWishlistProductIds(userId)).toEqual([fx.product.id]);
  });
});
