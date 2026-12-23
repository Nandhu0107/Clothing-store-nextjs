"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatINR } from "@/lib/money";
import { FreeDeliveryNote, LineImage, LineProblem } from "./bag-parts";
import { useShopper } from "./shopper-provider";

/** The mini bag that slides in after "Add to bag". */
export function BagDrawer() {
  const { cart, bagOpen, setBagOpen } = useShopper();
  const lines = cart?.lines ?? [];
  const close = () => setBagOpen(false);

  return (
    <Sheet open={bagOpen} onOpenChange={setBagOpen}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b">
          <SheetTitle>
            Your bag{cart && cart.itemCount > 0 ? ` (${cart.itemCount})` : ""}
          </SheetTitle>
          <SheetDescription className="sr-only">Items in your shopping bag</SheetDescription>
        </SheetHeader>

        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
            <p className="text-muted-foreground">Your bag is empty.</p>
            <Button variant="outline" onClick={close}>
              Continue shopping
            </Button>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y overflow-y-auto px-4">
              {lines.map((line) => (
                <li key={line.variantId} className="flex gap-3 py-4">
                  <LineImage line={line} className="w-16" />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <Link
                      href={`/p/${line.productSlug}`}
                      onClick={close}
                      className="line-clamp-2 font-medium hover:underline"
                    >
                      {line.productName}
                    </Link>
                    <p className="text-muted-foreground">
                      {line.color} · {line.size} · Qty {line.quantity}
                    </p>
                    <LineProblem line={line} />
                  </div>
                  <p className="font-medium tabular-nums">{formatINR(line.lineTotalPaise)}</p>
                </li>
              ))}
            </ul>

            <SheetFooter className="gap-4 border-t">
              {cart && <FreeDeliveryNote cart={cart} />}
              <div className="flex items-center justify-between text-base">
                <span>Subtotal</span>
                <span className="font-semibold tabular-nums">
                  {formatINR(cart?.subtotalPaise ?? 0)}
                </span>
              </div>
              <Button size="lg" asChild>
                <Link href="/cart" onClick={close}>
                  View bag and check out
                </Link>
              </Button>
              <Button variant="ghost" onClick={close}>
                Continue shopping
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
