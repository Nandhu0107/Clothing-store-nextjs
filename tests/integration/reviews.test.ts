import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { markDelivered, shipOrder } from "@/server/fulfilment";
import { loadProductReviews, reviewEligibility, setReviewApproval, submitReview } from "@/server/reviews";
import { getShippingProvider } from "@/server/shipping/provider";
import { createFixtures } from "./fixtures";

let fx: Awaited<ReturnType<typeof createFixtures>>;

beforeAll(async () => {
  process.env.PAYMENT_GATEWAY = "fake";
  process.env.SHIPPING_PROVIDER = "fake";
  fx = await createFixtures();
});

afterAll(async () => {
  await fx.cleanup();
  await db.$disconnect();
});

async function deliveredShopper() {
  const { userId, orderId } = await fx.placedOrder();
  await shipOrder(orderId, { provider: getShippingProvider() });
  await markDelivered(orderId);
  return userId;
}

describe("reviews", () => {
  it("are only for shoppers whose order was delivered", async () => {
    const { userId } = await fx.placedOrder();
    expect((await reviewEligibility(userId, fx.product.id)).canReview).toBe(false);
    expect(await submitReview(userId, fx.product.id, { rating: 5, title: "Great", body: null })).toEqual({
      ok: false,
      error: "You can review products from your delivered orders.",
    });
  });

  it("wait for approval before showing, with the shopper's first name", async () => {
    const userId = await deliveredShopper();
    const sent = await submitReview(userId, fx.product.id, { rating: 4, title: "Soft cotton", body: "Fits well." });
    expect(sent).toMatchObject({ ok: true });
    expect((await loadProductReviews(fx.product.id)).count).toBe(0);

    const review = await db.review.findFirstOrThrow({ where: { userId } });
    expect(review.isVerifiedPurchase).toBe(true);
    await setReviewApproval(review.id, true);
    const shown = await loadProductReviews(fx.product.id);
    expect(shown.count).toBe(1);
    expect(shown.average).toBe(4);
    expect(shown.reviews[0]).toMatchObject({ rating: 4, title: "Soft cotton", author: "Fixture S." });
  });

  it("go back for approval when edited", async () => {
    const userId = await deliveredShopper();
    await submitReview(userId, fx.product.id, { rating: 2, title: null, body: null });
    const review = await db.review.findFirstOrThrow({ where: { userId } });
    await setReviewApproval(review.id, true);
    await submitReview(userId, fx.product.id, { rating: 5, title: "Changed my mind", body: null });
    const edited = await db.review.findFirstOrThrow({ where: { userId } });
    expect(edited).toMatchObject({ id: review.id, rating: 5, isApproved: false });
  });

  it("checks the rating", async () => {
    const userId = await deliveredShopper();
    expect((await submitReview(userId, fx.product.id, { rating: 6, title: null, body: null })).ok).toBe(false);
  });
});
