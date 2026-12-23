import Image from "next/image";
import type { CartLine, CartSummary } from "@/lib/cart/rules";
import { formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Product photo, or a swatch-coloured block until photos are uploaded. */
export function LineImage({ line, className }: { line: CartLine; className?: string }) {
  return (
    <div className={cn("relative aspect-[3/4] shrink-0 overflow-hidden rounded-md bg-muted", className)}>
      {line.imageUrl ? (
        <Image src={line.imageUrl} alt={line.imageAlt} fill sizes="96px" loading="eager" className="object-cover" />
      ) : (
        <div
          aria-hidden
          className="size-full"
          style={{
            background: `linear-gradient(160deg, ${line.colorHex ?? "#e5e5e5"}33, ${line.colorHex ?? "#e5e5e5"}aa)`,
          }}
        />
      )}
    </div>
  );
}

/** Why a line can't be bought as it is; nothing when it can. */
export function LineProblem({ line }: { line: CartLine }) {
  const text =
    line.status === "unavailable"
      ? "No longer available. Please remove it."
      : line.status === "sold_out"
        ? "Sold out in this size. Please remove it."
        : line.status === "insufficient_stock"
          ? `Only ${line.stock} left. Please lower the quantity.`
          : null;
  if (!text) return null;
  return <p className="text-sm font-medium text-destructive">{text}</p>;
}

/** "Add ₹X more for free delivery" with a progress bar. */
export function FreeDeliveryNote({ cart }: { cart: CartSummary }) {
  const remaining = cart.freeShippingRemainingPaise;
  if (cart.lines.length === 0) return null;
  if (remaining <= 0) {
    return (
      <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
        You get free delivery on this order.
      </p>
    );
  }
  const threshold = cart.subtotalPaise + remaining;
  const percent = Math.min(100, Math.round((cart.subtotalPaise / threshold) * 100));
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm">
        Add <span className="font-semibold">{formatINR(remaining)}</span> more for free delivery.
      </p>
      <div
        role="progressbar"
        aria-label="Progress to free delivery"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-1.5 overflow-hidden rounded-full bg-muted"
      >
        <div className="h-full rounded-full bg-emerald-600" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
