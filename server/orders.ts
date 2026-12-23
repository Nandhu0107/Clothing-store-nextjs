import "server-only";
import { db } from "@/lib/db";

/** One of the shopper's own orders, or null (also for other people's ids). */
export async function getCustomerOrder(userId: string, orderId: string) {
  return db.order.findFirst({
    where: { id: orderId, userId },
    include: {
      items: true,
      payments: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
}

export type CustomerOrder = NonNullable<Awaited<ReturnType<typeof getCustomerOrder>>>;

export async function listCustomerOrders(userId: string) {
  return db.order.findMany({
    where: { userId, status: { notIn: ["PENDING_PAYMENT", "EXPIRED", "PAYMENT_FAILED"] } },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { items: { select: { productName: true, imageUrl: true, quantity: true } } },
  });
}

/** Everything the account order page shows. */
export async function getCustomerOrderDetail(userId: string, orderId: string) {
  const order = await db.order.findFirst({
    where: { id: orderId, userId },
    include: {
      items: { orderBy: { id: "asc" }, include: { returns: { orderBy: { createdAt: "desc" } } } },
      shipments: { orderBy: { createdAt: "asc" } },
      refunds: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!order) return null;
  const productIds = order.items.flatMap((i) => (i.productId ? [i.productId] : []));
  const [variants, reviews] = await Promise.all([
    db.productVariant.findMany({
      where: { productId: { in: productIds }, isActive: true },
      orderBy: [{ color: "asc" }, { size: "asc" }],
      select: { id: true, productId: true, size: true, color: true, stock: true },
    }),
    db.review.findMany({ where: { userId, productId: { in: productIds } }, select: { productId: true } }),
  ]);
  return {
    order,
    /** Other sizes/colours each item could be exchanged for. */
    exchangeOptions: Object.fromEntries(
      order.items.map((item) => [
        item.id,
        variants.filter((v) => v.productId === item.productId && v.id !== item.variantId),
      ]),
    ),
    reviewedProductIds: reviews.map((r) => r.productId),
  };
}
