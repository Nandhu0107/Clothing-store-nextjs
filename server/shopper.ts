import "server-only";
import type { CartSummary } from "@/lib/cart/rules";
import { getCartSummary } from "@/server/cart";
import { getCartOwner } from "@/server/cart-session";
import { getWishlistProductIds } from "@/server/wishlist";

/** What the storefront knows about this visitor, read at server time `at` (ms). */
export type ShopperSnapshot = {
  at: number;
  signedIn: boolean;
  cart: CartSummary;
  wishlistIds: string[];
};

/** The visitor's bag and wishlist. Reads cookies, so call it per request. */
export async function getShopperSnapshot(): Promise<ShopperSnapshot> {
  const owner = await getCartOwner();
  const userId = owner && "userId" in owner ? owner.userId : null;
  // Taken before the reads, so the snapshot includes every change made before `at`.
  const at = Date.now();
  const [cart, wishlistIds] = await Promise.all([
    getCartSummary(owner),
    userId ? getWishlistProductIds(userId) : [],
  ]);
  return { at, signedIn: userId !== null, cart, wishlistIds };
}
