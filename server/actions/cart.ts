"use server";

import { refresh } from "next/cache";
import { MAX_QTY_PER_ITEM, type CartSummary } from "@/lib/cart/rules";
import { getCurrentUser } from "@/lib/session";
import {
  addItem,
  getCartSummary,
  moveToWishlist,
  removeItem,
  setItemQuantity,
  type CartChange,
} from "@/server/cart";
import { getCartOwner, getOrCreateCartOwner } from "@/server/cart-session";

// `at` is the server time the bag was read at; the browser keeps the newest.
export type BagResult =
  | { ok: true; cart: CartSummary; at: number; notice?: string }
  | { ok: false; error: string; cart?: CartSummary; at?: number; needsLogin?: boolean };

const BAD_REQUEST: BagResult = { ok: false, error: "Something went wrong. Please try again." };

// Server Action arguments come from the browser: check them.
const isId = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= 64;

function notice(change: Extract<CartChange, { ok: true }>): string | undefined {
  if (change.limitedBy === "stock") return `Only ${change.quantity} left, so that's what's in your bag.`;
  if (change.limitedBy === "max") return `You can buy up to ${MAX_QTY_PER_ITEM} of this item.`;
  return undefined;
}

async function finish(
  owner: Parameters<typeof getCartSummary>[0],
  change: CartChange,
): Promise<BagResult> {
  const at = Date.now();
  const cart = await getCartSummary(owner);
  // Re-run this page's dynamic server parts (the shopper state in the layout).
  refresh();
  return change.ok
    ? { ok: true, cart, at, notice: notice(change) }
    : { ok: false, error: change.error, cart, at };
}

export async function addToBag(variantId: unknown, quantity: unknown = 1): Promise<BagResult> {
  if (!isId(variantId) || typeof quantity !== "number") return BAD_REQUEST;
  const owner = await getOrCreateCartOwner();
  return finish(owner, await addItem(owner, variantId, quantity));
}

export async function changeBagQuantity(variantId: unknown, quantity: unknown): Promise<BagResult> {
  if (!isId(variantId) || typeof quantity !== "number") return BAD_REQUEST;
  const owner = await getCartOwner();
  if (!owner) return { ok: false, error: "Your bag is empty." };
  return finish(owner, await setItemQuantity(owner, variantId, quantity));
}

export async function removeFromBag(variantId: unknown): Promise<BagResult> {
  if (!isId(variantId)) return BAD_REQUEST;
  const owner = await getCartOwner();
  if (!owner) return { ok: false, error: "Your bag is empty." };
  await removeItem(owner, variantId);
  return finish(owner, { ok: true, quantity: 0, limitedBy: null });
}

export async function moveBagItemToWishlist(variantId: unknown): Promise<BagResult> {
  if (!isId(variantId)) return BAD_REQUEST;
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sign in to save items.", needsLogin: true };
  await moveToWishlist(user.id, variantId);
  return finish({ userId: user.id }, { ok: true, quantity: 0, limitedBy: null });
}
