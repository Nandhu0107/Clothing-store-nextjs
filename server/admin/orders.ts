import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { OrderStatus, ReturnStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";

export const ORDER_TABS = {
  "to-ship": { label: "To ship", statuses: ["PAID", "COD_CONFIRMED", "PACKED"] },
  shipped: { label: "On the way", statuses: ["SHIPPED", "OUT_FOR_DELIVERY"] },
  delivered: { label: "Delivered", statuses: ["DELIVERED"] },
  cancelled: { label: "Cancelled", statuses: ["CANCELLED", "EXPIRED", "PAYMENT_FAILED"] },
  unpaid: { label: "Awaiting payment", statuses: ["PENDING_PAYMENT"] },
  all: { label: "All", statuses: null },
} satisfies Record<string, { label: string; statuses: OrderStatus[] | null }>;
export type OrderTab = keyof typeof ORDER_TABS;

const PAGE_SIZE = 50;

export async function listOrdersForAdmin(input: { tab: OrderTab; q: string; page: number }) {
  const statuses = ORDER_TABS[input.tab].statuses;
  const q = input.q.trim().replace(/^#/, "");
  const where: Prisma.OrderWhereInput = {
    ...(statuses && { status: { in: statuses } }),
    ...(q && {
      OR: [
        ...(/^\d+$/.test(q) ? [{ number: Number(q) }] : []),
        { email: { contains: q, mode: "insensitive" as const } },
        { phone: { contains: q } },
        { invoiceNumber: { equals: q.toUpperCase() } },
      ],
    }),
  };
  const [orders, total, counts] = await Promise.all([
    db.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (input.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { user: { select: { name: true } }, items: { select: { quantity: true } } },
    }),
    db.order.count({ where }),
    db.order.groupBy({ by: ["status"], _count: true }),
  ]);
  const countFor = (list: OrderStatus[] | null) =>
    counts.filter((c) => !list || list.includes(c.status)).reduce((sum, c) => sum + c._count, 0);
  return {
    orders,
    total,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    tabCounts: Object.fromEntries(
      Object.entries(ORDER_TABS).map(([key, tab]) => [key, countFor(tab.statuses)]),
    ) as Record<OrderTab, number>,
  };
}

export async function getOrderForAdmin(id: string) {
  return db.order.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, name: true, email: true } },
      items: { orderBy: { id: "asc" } },
      payments: { orderBy: { createdAt: "asc" } },
      shipments: { orderBy: { createdAt: "asc" } },
      refunds: { orderBy: { createdAt: "asc" } },
      returns: { orderBy: { createdAt: "desc" }, include: { orderItem: { select: { productName: true, size: true, color: true } } } },
    },
  });
}

export const RETURN_TABS = {
  open: { label: "Needs action", statuses: ["REQUESTED", "APPROVED", "PICKED_UP", "RECEIVED"] },
  done: { label: "Done", statuses: ["REFUNDED", "EXCHANGED", "REJECTED", "CLOSED"] },
} satisfies Record<string, { label: string; statuses: ReturnStatus[] }>;
export type ReturnTab = keyof typeof RETURN_TABS;

export async function listReturnsForAdmin(tab: ReturnTab) {
  return db.returnRequest.findMany({
    where: { status: { in: RETURN_TABS[tab].statuses } },
    orderBy: { createdAt: tab === "open" ? "asc" : "desc" },
    take: 100,
    include: {
      order: { select: { number: true, paymentMethod: true } },
      orderItem: { select: { productName: true, size: true, color: true } },
      user: { select: { name: true } },
    },
  });
}

export async function getReturnForAdmin(id: string) {
  const request = await db.returnRequest.findUnique({
    where: { id },
    include: {
      order: { select: { id: true, number: true, paymentMethod: true, email: true, phone: true, shippingAddress: true } },
      orderItem: true,
      user: { select: { name: true, email: true } },
      refunds: true,
    },
  });
  if (!request) return null;
  const [exchangeVariant, pickup] = await Promise.all([
    request.exchangeVariantId
      ? db.productVariant.findUnique({
          where: { id: request.exchangeVariantId },
          select: { size: true, color: true, stock: true, sku: true },
        })
      : null,
    request.pickupShipmentId ? db.shipment.findUnique({ where: { id: request.pickupShipmentId } }) : null,
  ]);
  return { request, exchangeVariant, pickup };
}

export async function listCustomersForAdmin(input: { q: string; page: number }) {
  const q = input.q.trim();
  const where: Prisma.UserWhereInput = {
    OR: [{ role: null }, { role: { not: "admin" } }],
    ...(q && {
      AND: [{ OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] }],
    }),
  };
  const [users, total] = await Promise.all([
    db.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (input.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { id: true, name: true, email: true, createdAt: true },
    }),
    db.user.count({ where }),
  ]);
  const spend = await db.order.groupBy({
    by: ["userId"],
    where: {
      userId: { in: users.map((u) => u.id) },
      status: { notIn: ["PENDING_PAYMENT", "EXPIRED", "PAYMENT_FAILED", "CANCELLED"] },
    },
    _count: true,
    _sum: { totalPaise: true },
  });
  return {
    customers: users.map((u) => {
      const s = spend.find((x) => x.userId === u.id);
      return { ...u, orders: s?._count ?? 0, spentPaise: s?._sum.totalPaise ?? 0 };
    }),
    total,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function getCustomerForAdmin(id: string) {
  return db.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      createdAt: true,
      addresses: { orderBy: { isDefault: "desc" } },
      orders: { orderBy: { createdAt: "desc" }, take: 50 },
    },
  });
}
