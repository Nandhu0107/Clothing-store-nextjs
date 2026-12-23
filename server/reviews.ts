import "server-only";
import { db } from "@/lib/db";

// Product reviews: only from shoppers with a delivered order for the product,
// one per product, shown after an admin approves them.

export type ReviewInput = { rating: number; title: string | null; body: string | null };

export async function reviewEligibility(userId: string, productId: string) {
  const [item, existing] = await Promise.all([
    db.orderItem.findFirst({
      where: { productId, order: { userId, status: "DELIVERED" } },
      orderBy: { order: { deliveredAt: "desc" } },
      select: { id: true },
    }),
    db.review.findUnique({ where: { productId_userId: { productId, userId } } }),
  ]);
  return { canReview: Boolean(item), orderItemId: item?.id ?? null, existing };
}

export async function submitReview(
  userId: string,
  productId: string,
  input: ReviewInput,
): Promise<{ ok: true; reviewId: string } | { ok: false; error: string }> {
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    return { ok: false, error: "Choose 1 to 5 stars." };
  }
  const { canReview, orderItemId } = await reviewEligibility(userId, productId);
  if (!canReview) return { ok: false, error: "You can review products from your delivered orders." };
  const data = {
    rating: input.rating,
    title: input.title?.trim().slice(0, 80) || null,
    body: input.body?.trim().slice(0, 2000) || null,
    isVerifiedPurchase: true,
    isApproved: false,
    orderItemId,
  };
  const review = await db.review.upsert({
    where: { productId_userId: { productId, userId } },
    create: { productId, userId, ...data },
    update: data,
  });
  return { ok: true, reviewId: review.id };
}

/** "Asha Verma" → "Asha V." */
function shortName(name: string) {
  const [first, ...rest] = name.trim().split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${last[0].toUpperCase()}.` : first || "Customer";
}

export type ProductReviews = {
  count: number;
  average: number | null;
  reviews: { id: string; rating: number; title: string | null; body: string | null; author: string; date: string }[];
};

/** Approved reviews for the product page (cached by the caller). */
export async function loadProductReviews(productId: string): Promise<ProductReviews> {
  const where = { productId, isApproved: true };
  const [aggregate, rows] = await Promise.all([
    db.review.aggregate({ where, _avg: { rating: true }, _count: true }),
    db.review.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { user: { select: { name: true } } },
    }),
  ]);
  return {
    count: aggregate._count,
    average: aggregate._avg.rating === null ? null : Math.round(aggregate._avg.rating * 10) / 10,
    reviews: rows.map((r) => ({
      id: r.id,
      rating: r.rating,
      title: r.title,
      body: r.body,
      author: shortName(r.user.name),
      date: r.updatedAt.toISOString(),
    })),
  };
}

export async function setReviewApproval(reviewId: string, approved: boolean) {
  await db.review.update({ where: { id: reviewId }, data: { isApproved: approved } });
}

export async function deleteReview(reviewId: string) {
  await db.review.deleteMany({ where: { id: reviewId } });
}

export async function listReviewsForAdmin(filter: "pending" | "approved") {
  return db.review.findMany({
    where: { isApproved: filter === "approved" },
    orderBy: { updatedAt: "desc" },
    take: 100,
    include: { user: { select: { name: true, email: true } }, product: { select: { name: true, slug: true } } },
  });
}
