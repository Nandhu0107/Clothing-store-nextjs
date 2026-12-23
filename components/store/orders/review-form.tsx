"use client";

import { useActionState, useState } from "react";
import { StarIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { initialFormState } from "@/lib/action-result";
import { cn } from "@/lib/utils";
import { submitMyReview } from "@/server/actions/orders";

export function ReviewForm({
  productId,
  existing,
}: {
  productId: string;
  existing: { rating: number; title: string | null; body: string | null } | null;
}) {
  const [state, action, pending] = useActionState(submitMyReview, initialFormState);
  const [rating, setRating] = useState(existing?.rating ?? 0);

  return (
    <form action={action} className="flex max-w-xl flex-col gap-5">
      <input type="hidden" name="productId" value={productId} />
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Your rating</legend>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer rounded-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
              <input
                type="radio"
                name="rating"
                value={n}
                checked={rating === n}
                onChange={() => setRating(n)}
                className="sr-only"
                aria-label={`${n} star${n === 1 ? "" : "s"}`}
                required
              />
              <StarIcon
                aria-hidden
                className={cn("size-7", n <= rating ? "fill-amber-400 text-amber-500" : "text-muted-foreground")}
              />
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-2">
        <Label htmlFor="title">Headline (optional)</Label>
        <Input id="title" name="title" maxLength={80} defaultValue={existing?.title ?? ""} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="body">Your review (optional)</Label>
        <Textarea id="body" name="body" maxLength={2000} rows={5} defaultValue={existing?.body ?? ""} />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending || rating === 0}>
          {pending ? "Sending…" : existing ? "Update review" : "Submit review"}
        </Button>
        {state.message && (
          <p role={state.ok ? "status" : "alert"} className={cn("text-sm", state.ok ? "text-emerald-700" : "text-destructive")}>
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
