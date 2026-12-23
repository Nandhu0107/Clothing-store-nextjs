"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/session";
import { addToWishlist, getWishlistProductIds, removeFromWishlist } from "@/server/wishlist";

export type WishlistResult =
  | { ok: true; productIds: string[]; at: number }
  | { ok: false; needsLogin?: boolean; error?: string };

/** Saves (`saved: true`) or un-saves a product for the signed-in shopper. */
export async function setWishlisted(productId: unknown, saved: unknown): Promise<WishlistResult> {
  if (typeof productId !== "string" || productId.length > 64 || typeof saved !== "boolean") {
    return { ok: false, error: "Something went wrong. Please try again." };
  }
  const user = await getCurrentUser();
  if (!user) return { ok: false, needsLogin: true };

  if (saved) {
    const result = await addToWishlist(user.id, productId);
    if (!result.ok) return { ok: false, error: "This product is no longer available." };
  } else {
    await removeFromWishlist(user.id, productId);
  }
  const at = Date.now();
  const productIds = await getWishlistProductIds(user.id);
  refresh();
  return { ok: true, productIds, at };
}
