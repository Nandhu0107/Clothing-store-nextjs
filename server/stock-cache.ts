import "server-only";
import { revalidateTag } from "next/cache";
import { db } from "@/lib/db";

// Product pages are cached for hours (server/catalog.ts). Stock changes with
// every order, cancellation and return, so each product page also carries a
// stock tag that is expired at once when its stock changes: otherwise a
// sold-out size would still look available until the cache ran out.

export const productStockTag = (productId: string) => `product-stock:${productId}`;

/** Call after the transaction that changed stock has committed. */
export function expireProductStock(productIds: Iterable<string | null | undefined>): void {
  for (const id of new Set([...productIds].filter((v): v is string => Boolean(v)))) {
    try {
      // { expire: 0 }: the next visitor gets fresh stock, never a stale page.
      revalidateTag(productStockTag(id), { expire: 0 });
    } catch (error) {
      // Outside a Next.js request (tests, scripts) there is no cache to expire.
      if (process.env.NODE_ENV !== "test") console.error(`Could not expire cached stock for product ${id}`, error);
    }
  }
}

/** Expires the cached stock of every product in an order. */
export async function expireOrderStock(orderId: string): Promise<void> {
  const items = await db.orderItem.findMany({ where: { orderId }, select: { productId: true } });
  expireProductStock(items.map((i) => i.productId));
}
