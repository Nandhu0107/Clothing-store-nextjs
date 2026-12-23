import "server-only";
import { db } from "@/lib/db";
import { cardSelect, toCards, type ProductCardData } from "@/server/catalog";

// Wishlist: products a signed-in shopper saved for later (not a size/colour).

export async function addToWishlist(userId: string, productId: string): Promise<{ ok: boolean }> {
  const product = await db.product.findFirst({
    where: { id: productId, status: "ACTIVE" },
    select: { id: true },
  });
  if (!product) return { ok: false };
  await db.wishlistItem.upsert({
    where: { userId_productId: { userId, productId } },
    create: { userId, productId },
    update: {},
  });
  return { ok: true };
}

export async function removeFromWishlist(userId: string, productId: string): Promise<void> {
  await db.wishlistItem.deleteMany({ where: { userId, productId } });
}

export async function getWishlistProductIds(userId: string): Promise<string[]> {
  const rows = await db.wishlistItem.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: { productId: true },
  });
  return rows.map((r) => r.productId);
}

/** Saved products that are still on sale, newest saved first. */
export async function getWishlistCards(userId: string): Promise<ProductCardData[]> {
  const rows = await db.wishlistItem.findMany({
    where: { userId, product: { status: "ACTIVE" } },
    orderBy: { createdAt: "desc" },
    select: { product: { select: cardSelect } },
  });
  return toCards(rows.map((r) => r.product));
}
