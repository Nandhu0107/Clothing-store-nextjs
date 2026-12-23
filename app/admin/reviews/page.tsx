import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ActionButton } from "@/components/orders/action-button";
import { Stars } from "@/components/store/product/product-reviews";
import { requireAdmin } from "@/lib/session";
import { cn } from "@/lib/utils";
import { moderateReviewAction } from "@/server/actions/admin/orders";
import { listReviewsForAdmin } from "@/server/reviews";

export const metadata: Metadata = { title: "Reviews" };

export default function AdminReviewsPage(props: PageProps<"/admin/reviews">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <ReviewsContent {...props} />
    </Suspense>
  );
}

async function ReviewsContent({ searchParams }: PageProps<"/admin/reviews">) {
  await requireAdmin();
  const sp = await searchParams;
  const tab = sp.tab === "approved" ? "approved" : "pending";
  const reviews = await listReviewsForAdmin(tab);

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <AdminPageHeader title="Reviews" description="Only shoppers with a delivered order can review. Approve to show on the product page." />
      <nav aria-label="Review status" className="flex gap-1">
        {(["pending", "approved"] as const).map((key) => (
          <Link
            key={key}
            href={`/admin/reviews?tab=${key}`}
            aria-current={key === tab ? "page" : undefined}
            className={cn("rounded-md px-3 py-1.5 text-sm", key === tab ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted")}
          >
            {key === "pending" ? "Waiting" : "Shown"}
          </Link>
        ))}
      </nav>
      {reviews.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">No reviews here.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {reviews.map((r) => (
            <li key={r.id} className="flex flex-wrap justify-between gap-4 rounded-lg border bg-card p-4">
              <div className="flex max-w-xl flex-col gap-1 text-sm">
                <Link href={`/p/${r.product.slug}`} className="font-medium hover:underline">
                  {r.product.name}
                </Link>
                <Stars rating={r.rating} />
                {r.title && <p className="font-medium">{r.title}</p>}
                {r.body && <p className="whitespace-pre-line text-muted-foreground">{r.body}</p>}
                <p className="text-xs text-muted-foreground">
                  {r.user.name} · {r.user.email}
                </p>
              </div>
              <div className="flex items-start gap-2">
                {tab === "pending" ? (
                  <ActionButton action={moderateReviewAction} fields={{ reviewId: r.id, decision: "approve" }} label="Approve" />
                ) : (
                  <ActionButton action={moderateReviewAction} fields={{ reviewId: r.id, decision: "hide" }} label="Hide" variant="outline" />
                )}
                <ActionButton
                  action={moderateReviewAction}
                  fields={{ reviewId: r.id, decision: "delete" }}
                  label="Delete"
                  variant="ghost"
                  confirm="Delete this review?"
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
