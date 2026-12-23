import "server-only";
import { db } from "@/lib/db";
import { LOW_STOCK_THRESHOLD } from "@/lib/config";

export async function getDashboardStats() {
  const [
    activeProducts,
    draftProducts,
    unitsInStock,
    customers,
    ordersToShip,
    lowStock,
    today,
    openReturns,
    pendingReviews,
    recentOrders,
  ] = await Promise.all([
    db.product.count({ where: { status: "ACTIVE" } }),
    db.product.count({ where: { status: "DRAFT" } }),
    db.productVariant.aggregate({
      where: { isActive: true },
      _sum: { stock: true },
    }),
    db.user.count({
      where: { OR: [{ role: null }, { role: { not: "admin" } }] },
    }),
    db.order.count({ where: { status: { in: ["PAID", "COD_CONFIRMED", "PACKED"] } } }),
    db.productVariant.findMany({
      where: {
        isActive: true,
        stock: { lte: LOW_STOCK_THRESHOLD },
        product: { status: "ACTIVE" },
      },
      orderBy: [{ stock: "asc" }, { sku: "asc" }],
      take: 10,
      select: {
        id: true,
        sku: true,
        size: true,
        color: true,
        stock: true,
        product: { select: { name: true } },
      },
    }),
    db.order.aggregate({
      where: {
        placedAt: { gte: startOfIndianDay(new Date()) },
        status: { notIn: ["PENDING_PAYMENT", "EXPIRED", "PAYMENT_FAILED", "CANCELLED"] },
      },
      _count: true,
      _sum: { totalPaise: true },
    }),
    db.returnRequest.count({ where: { status: { in: ["REQUESTED", "RECEIVED"] } } }),
    db.review.count({ where: { isApproved: false } }),
    db.order.findMany({
      where: { status: { notIn: ["PENDING_PAYMENT", "EXPIRED", "PAYMENT_FAILED"] } },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, number: true, status: true, totalPaise: true, email: true, placedAt: true },
    }),
  ]);

  return {
    ordersToday: today._count,
    revenueTodayPaise: today._sum.totalPaise ?? 0,
    openReturns,
    pendingReviews,
    recentOrders,
    activeProducts,
    draftProducts,
    unitsInStock: unitsInStock._sum.stock ?? 0,
    customers,
    ordersToShip,
    lowStock,
  };
}

/** Midnight today in India time, as a UTC instant. */
function startOfIndianDay(now: Date): Date {
  const offset = 330 * 60_000;
  const ist = new Date(now.getTime() + offset);
  ist.setUTCHours(0, 0, 0, 0);
  return new Date(ist.getTime() - offset);
}
