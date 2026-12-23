import { StarIcon } from "lucide-react";
import type { ProductReviews as Reviews } from "@/server/reviews";
import { cn } from "@/lib/utils";

export function Stars({ rating, className }: { rating: number; className?: string }) {
  return (
    <span className={cn("inline-flex", className)} role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <StarIcon
          key={n}
          aria-hidden
          className={cn("size-4", n <= Math.round(rating) ? "fill-amber-400 text-amber-500" : "text-muted-foreground/40")}
        />
      ))}
    </span>
  );
}

export function ProductReviews({ reviews }: { reviews: Reviews }) {
  return (
    <section className="mt-12 border-t pt-8" aria-labelledby="reviews-heading">
      <div className="flex flex-wrap items-baseline gap-3">
        <h2 id="reviews-heading" className="text-lg font-semibold">
          Reviews
        </h2>
        {reviews.average !== null && (
          <p className="flex items-center gap-2 text-sm">
            <Stars rating={reviews.average} />
            <span>
              {reviews.average} out of 5 · {reviews.count} review{reviews.count === 1 ? "" : "s"}
            </span>
          </p>
        )}
      </div>
      {reviews.count === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">
          No reviews yet. Bought this? Review it from your orders once it arrives.
        </p>
      ) : (
        <ul className="mt-4 grid gap-6 md:grid-cols-2">
          {reviews.reviews.map((r) => (
            <li key={r.id} className="flex flex-col gap-1">
              <Stars rating={r.rating} />
              {r.title && <p className="font-medium">{r.title}</p>}
              {r.body && <p className="whitespace-pre-line text-sm text-muted-foreground">{r.body}</p>}
              <p className="text-xs text-muted-foreground">
                {r.author} · Verified purchase ·{" "}
                {new Date(r.date).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
