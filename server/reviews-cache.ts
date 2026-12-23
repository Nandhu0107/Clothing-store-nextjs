import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { loadProductReviews } from "@/server/reviews";

export const REVIEWS_TAG = "reviews";

/** Approved reviews for the product page; refreshed when an admin moderates. */
export async function getProductReviews(productId: string) {
  "use cache";
  cacheLife("hours");
  cacheTag(REVIEWS_TAG);
  return loadProductReviews(productId);
}
