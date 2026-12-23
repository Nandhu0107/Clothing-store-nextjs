import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import {
  MAX_QTY_PER_ITEM,
  mergedQuantity,
  quantityAfterAdd,
  summarizeCart,
  type CartLineInput,
  type CartSummary,
} from "@/lib/cart/rules";
import { db } from "@/lib/db";
import { getShippingSettings } from "@/server/settings";

// The shopping bag. A bag belongs to a signed-in user or, before sign-in, to
// a random guest token kept in a cookie (see server/cart-session.ts). The bag
// never holds stock: availability is checked again at checkout.

export type CartOwner = { userId: string } | { guestToken: string };

export type CartChange =
  | { ok: true; quantity: number; limitedBy: "stock" | "max" | null }
  | { ok: false; error: string };

const UNAVAILABLE = "This item is no longer available.";
const SOLD_OUT = "Sorry, this size just sold out.";

/** Prisma filter for the owner's cart. Never returns an empty filter. */
function ownerWhere(owner: CartOwner): { userId: string } | { guestToken: string } {
  if ("userId" in owner && owner.userId) return { userId: owner.userId };
  if ("guestToken" in owner && owner.guestToken) return { guestToken: owner.guestToken };
  throw new Error("Cart owner is missing");
}

export const lineSelect = {
  quantity: true,
  variant: {
    select: {
      id: true,
      size: true,
      color: true,
      colorHex: true,
      pricePaise: true,
      mrpPaise: true,
      stock: true,
      isActive: true,
      product: {
        select: {
          id: true,
          name: true,
          slug: true,
          status: true,
          images: {
            orderBy: { position: "asc" },
            take: 12,
            select: { url: true, alt: true, color: true },
          },
        },
      },
    },
  },
} satisfies Prisma.CartItemSelect;

export type LineRow = Prisma.CartItemGetPayload<{ select: typeof lineSelect }>;

export function toLineInput({ quantity, variant }: LineRow): CartLineInput {
  const { product } = variant;
  // Prefer a photo of this colour, then one for all colours.
  const image =
    product.images.find((img) => img.color === variant.color) ??
    product.images.find((img) => img.color === null) ??
    product.images[0];
  return {
    variantId: variant.id,
    productId: product.id,
    productName: product.name,
    productSlug: product.slug,
    size: variant.size,
    color: variant.color,
    colorHex: variant.colorHex,
    imageUrl: image?.url ?? null,
    imageAlt: image?.alt || `${product.name} in ${variant.color}`,
    pricePaise: variant.pricePaise,
    mrpPaise: variant.mrpPaise,
    quantity,
    stock: variant.stock,
    available: variant.isActive && product.status === "ACTIVE",
  };
}

export async function getCartSummary(owner: CartOwner | null): Promise<CartSummary> {
  const [cart, settings] = await Promise.all([
    owner
      ? db.cart.findUnique({
          where: ownerWhere(owner),
          select: { items: { orderBy: { createdAt: "asc" }, select: lineSelect } },
        })
      : null,
    getShippingSettings(),
  ]);
  return summarizeCart((cart?.items ?? []).map(toLineInput), {
    freeShippingThresholdPaise: settings.freeShippingThresholdPaise,
  });
}

async function loadVariant(variantId: string) {
  return db.productVariant.findUnique({
    where: { id: variantId },
    select: { stock: true, isActive: true, product: { select: { status: true } } },
  });
}

function isWholeNumber(n: number, min: number) {
  return Number.isInteger(n) && n >= min && n <= MAX_QTY_PER_ITEM;
}

export async function addItem(
  owner: CartOwner,
  variantId: string,
  quantity: number,
): Promise<CartChange> {
  if (!isWholeNumber(quantity, 1)) return { ok: false, error: "Choose a quantity from 1 to 10." };
  const variant = await loadVariant(variantId);
  if (!variant || !variant.isActive || variant.product.status !== "ACTIVE") {
    return { ok: false, error: UNAVAILABLE };
  }
  if (variant.stock <= 0) return { ok: false, error: SOLD_OUT };

  const where = ownerWhere(owner);
  const cart = await db.cart.upsert({
    where,
    create: where,
    update: { updatedAt: new Date() },
    select: { id: true },
  });
  const existing = await db.cartItem.findUnique({
    where: { cartId_variantId: { cartId: cart.id, variantId } },
    select: { quantity: true },
  });
  const current = existing?.quantity ?? 0;
  const next = quantityAfterAdd(current, quantity, variant.stock);
  if (next.quantity <= current) {
    return {
      ok: false,
      error:
        next.limitedBy === "max"
          ? `You can buy up to ${MAX_QTY_PER_ITEM} of this item.`
          : `Only ${variant.stock} left, and they're all in your bag.`,
    };
  }

  await db.cartItem.upsert({
    where: { cartId_variantId: { cartId: cart.id, variantId } },
    create: { cartId: cart.id, variantId, quantity: next.quantity },
    update: { quantity: next.quantity },
  });
  return { ok: true, ...next };
}

export async function setItemQuantity(
  owner: CartOwner,
  variantId: string,
  quantity: number,
): Promise<CartChange> {
  if (!Number.isInteger(quantity) || quantity < 0) {
    return { ok: false, error: "Choose a quantity from 1 to 10." };
  }
  const item = await db.cartItem.findFirst({
    where: { variantId, cart: ownerWhere(owner) },
    select: { id: true },
  });
  if (!item) return { ok: false, error: "That item isn't in your bag." };

  if (quantity === 0) {
    await db.cartItem.delete({ where: { id: item.id } });
    return { ok: true, quantity: 0, limitedBy: null };
  }
  const variant = await loadVariant(variantId);
  if (!variant || !variant.isActive || variant.product.status !== "ACTIVE") {
    return { ok: false, error: UNAVAILABLE };
  }
  if (variant.stock <= 0) return { ok: false, error: SOLD_OUT };

  const next = quantityAfterAdd(0, quantity, variant.stock);
  await db.cartItem.update({ where: { id: item.id }, data: { quantity: next.quantity } });
  return { ok: true, ...next };
}

export async function removeItem(owner: CartOwner, variantId: string): Promise<void> {
  await db.cartItem.deleteMany({ where: { variantId, cart: ownerWhere(owner) } });
}

/**
 * After sign-in: moves the guest bag's lines into the account bag (adding
 * quantities for items in both) and deletes the guest bag.
 */
export async function mergeGuestCart(guestToken: string, userId: string): Promise<void> {
  if (!guestToken || !userId) return;
  await db.$transaction(async (tx) => {
    const guest = await tx.cart.findUnique({
      where: { guestToken },
      select: { id: true, items: { select: { variantId: true, quantity: true } } },
    });
    if (!guest) return;

    const account = await tx.cart.findUnique({ where: { userId }, select: { id: true } });
    if (!account) {
      await tx.cart.update({ where: { id: guest.id }, data: { userId, guestToken: null } });
      return;
    }

    for (const item of guest.items) {
      const key = { cartId_variantId: { cartId: account.id, variantId: item.variantId } };
      const existing = await tx.cartItem.findUnique({ where: key, select: { quantity: true } });
      await tx.cartItem.upsert({
        where: key,
        create: { cartId: account.id, variantId: item.variantId, quantity: mergedQuantity(0, item.quantity) },
        update: { quantity: mergedQuantity(existing?.quantity ?? 0, item.quantity) },
      });
    }
    await tx.cart.delete({ where: { id: guest.id } });
  });
}

/** Saves the line's product to the wishlist and removes the line. */
export async function moveToWishlist(userId: string, variantId: string): Promise<void> {
  const variant = await db.productVariant.findUnique({
    where: { id: variantId },
    select: { productId: true },
  });
  await db.$transaction([
    ...(variant
      ? [
          db.wishlistItem.upsert({
            where: { userId_productId: { userId, productId: variant.productId } },
            create: { userId, productId: variant.productId },
            update: {},
          }),
        ]
      : []),
    db.cartItem.deleteMany({ where: { variantId, cart: { userId } } }),
  ]);
}
