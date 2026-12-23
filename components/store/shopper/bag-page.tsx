"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { MinusIcon, PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MAX_QTY_PER_ITEM, type CartLine } from "@/lib/cart/rules";
import { formatINR } from "@/lib/money";
import {
  changeBagQuantity,
  moveBagItemToWishlist,
  removeFromBag,
  type BagResult,
} from "@/server/actions/cart";
import { FreeDeliveryNote, LineImage, LineProblem } from "./bag-parts";
import { useShopper } from "./shopper-provider";

/** The /cart page body. Reads the bag from ShopperProvider. */
export function BagPage() {
  const { loaded, cart, signedIn } = useShopper();

  if (!loaded || !cart) return <BagSkeleton />;

  if (cart.lines.length === 0) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-lg border bg-card p-8">
        <p className="text-lg font-medium">Your bag is empty</p>
        <p className="text-muted-foreground">
          {signedIn
            ? "Items you add will show up here."
            : "Items you add will show up here. Signed in before? Sign in to see your bag."}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href="/shop">Start shopping</Link>
          </Button>
          {!signedIn && (
            <Button variant="outline" asChild>
              <Link href="/login?next=%2Fcart">Sign in</Link>
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_22rem] lg:items-start">
      <ul className="divide-y rounded-lg border bg-card" aria-label="Items in your bag">
        {cart.lines.map((line) => (
          <BagLine key={line.variantId} line={line} signedIn={signedIn} />
        ))}
      </ul>

      <section aria-labelledby="summary-heading" className="flex flex-col gap-4 rounded-lg border bg-card p-5">
        <h2 id="summary-heading" className="text-lg font-semibold">
          Order summary
        </h2>
        <dl className="flex flex-col gap-2 text-sm">
          <div className="flex justify-between">
            <dt>Price ({cart.itemCount} {cart.itemCount === 1 ? "item" : "items"})</dt>
            <dd className="tabular-nums">{formatINR(cart.mrpTotalPaise)}</dd>
          </div>
          {cart.savingsPaise > 0 && (
            <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
              <dt>Discount on MRP</dt>
              <dd className="tabular-nums">−{formatINR(cart.savingsPaise)}</dd>
            </div>
          )}
          <div className="flex justify-between">
            <dt>Delivery</dt>
            <dd>{cart.freeShippingRemainingPaise <= 0 ? "Free" : "Calculated at checkout"}</dd>
          </div>
          <div className="mt-2 flex justify-between border-t pt-3 text-base font-semibold">
            <dt>Subtotal</dt>
            <dd className="tabular-nums">{formatINR(cart.subtotalPaise)}</dd>
          </div>
        </dl>
        <p className="text-xs text-muted-foreground">Prices include GST.</p>
        <FreeDeliveryNote cart={cart} />

        {!cart.canCheckout && (
          <p className="text-sm text-destructive" role="status">
            Some items need your attention before you can check out.
          </p>
        )}
        {signedIn ? (
          cart.canCheckout ? (
            <Button size="lg" asChild>
              <Link href="/checkout">Check out</Link>
            </Button>
          ) : (
            <Button size="lg" disabled>
              Check out
            </Button>
          )
        ) : (
          <Button size="lg" asChild>
            <Link href="/login?next=%2Fcart">Sign in to check out</Link>
          </Button>
        )}
      </section>
    </div>
  );
}

function BagLine({ line, signedIn }: { line: CartLine; signedIn: boolean }) {
  const router = useRouter();
  const { applyCart } = useShopper();
  const [pending, startTransition] = useTransition();
  const maxQuantity = Math.max(1, Math.min(MAX_QTY_PER_ITEM, line.stock));

  function run(action: () => Promise<BagResult>) {
    startTransition(async () => {
      const result = await action();
      if (result.cart && result.at !== undefined) applyCart(result.cart, result.at);
      if (result.ok) {
        if (result.notice) toast(result.notice);
      } else if (result.needsLogin) {
        router.push("/login?next=%2Fcart");
      } else {
        toast.error(result.error);
      }
    });
  }

  return (
    <li className="flex gap-4 p-4" aria-busy={pending}>
      <Link href={`/p/${line.productSlug}`} className="w-20 sm:w-24" tabIndex={-1} aria-hidden>
        <LineImage line={line} />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <div className="min-w-0">
            <Link href={`/p/${line.productSlug}`} className="font-medium hover:underline">
              {line.productName}
            </Link>
            <p className="text-sm text-muted-foreground">
              {line.color} · Size {line.size}
            </p>
          </div>
          <p className="text-right">
            <span className="font-semibold tabular-nums">{formatINR(line.lineTotalPaise)}</span>
            {line.mrpPaise > line.pricePaise && (
              <span className="block text-xs text-muted-foreground line-through tabular-nums">
                <span className="sr-only">MRP </span>
                {formatINR(line.mrpPaise * line.quantity)}
              </span>
            )}
          </p>
        </div>

        <LineProblem line={line} />

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div
            role="group"
            aria-label={`Quantity of ${line.productName}`}
            className="flex items-center rounded-md border bg-card"
          >
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Decrease quantity of ${line.productName}`}
              disabled={pending || line.quantity <= 1}
              onClick={() => run(() => changeBagQuantity(line.variantId, line.quantity - 1))}
            >
              <MinusIcon />
            </Button>
            <span className="min-w-8 text-center text-sm tabular-nums" aria-live="polite">
              {line.quantity}
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Increase quantity of ${line.productName}`}
              disabled={pending || line.quantity >= maxQuantity}
              onClick={() => run(() => changeBagQuantity(line.variantId, line.quantity + 1))}
            >
              <PlusIcon />
            </Button>
          </div>

          <Button
            variant="link"
            size="sm"
            className="h-auto px-0 text-muted-foreground"
            disabled={pending}
            aria-label={`Remove ${line.productName}`}
            onClick={() => run(() => removeFromBag(line.variantId))}
          >
            Remove
          </Button>
          {signedIn && (
            <Button
              variant="link"
              size="sm"
              className="h-auto px-0 text-muted-foreground"
              disabled={pending}
              aria-label={`Move to wishlist: ${line.productName}`}
              onClick={() => run(() => moveBagItemToWishlist(line.variantId))}
            >
              Move to wishlist
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

function BagSkeleton() {
  return (
    <div className="grid animate-pulse gap-8 lg:grid-cols-[1fr_22rem]" aria-busy>
      <div className="h-40 rounded-lg bg-muted" />
      <div className="h-64 rounded-lg bg-muted" />
      <span className="sr-only">Loading your bag…</span>
    </div>
  );
}
