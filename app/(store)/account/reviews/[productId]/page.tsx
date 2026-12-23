import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import AccountLoading from "@/app/(store)/account/loading";
import { BackLink } from "@/components/store/orders/back-link";
import { ReviewForm } from "@/components/store/orders/review-form";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { reviewEligibility } from "@/server/reviews";

export const metadata: Metadata = { title: "Write a review", robots: { index: false } };

export default function ReviewPage({ params }: PageProps<"/account/reviews/[productId]">) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <ReviewContent params={params} />
    </Suspense>
  );
}

async function ReviewContent({ params }: Pick<PageProps<"/account/reviews/[productId]">, "params">) {
  const { productId } = await params;
  const user = await requireUser(`/account/reviews/${productId}`);
  const [product, eligibility] = await Promise.all([
    db.product.findUnique({ where: { id: productId }, select: { name: true } }),
    reviewEligibility(user.id, productId),
  ]);
  if (!product) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <BackLink href="/account/orders" label="Your orders" />
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Review {product.name}</h1>
        <p className="mt-1 text-muted-foreground">Reviews appear on the product page once we&apos;ve checked them.</p>
      </div>
      {eligibility.canReview ? (
        <ReviewForm productId={productId} existing={eligibility.existing} />
      ) : (
        <p>You can review products from your delivered orders.</p>
      )}
    </div>
  );
}
