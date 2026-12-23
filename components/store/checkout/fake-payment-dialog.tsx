"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatINR } from "@/lib/money";

/** Development stand-in for Razorpay Checkout (PAYMENT_GATEWAY=fake). */
export function FakePaymentDialog({
  amountPaise,
  onSucceed,
  onFail,
  onCancel,
}: {
  amountPaise: number;
  onSucceed: () => Promise<void>;
  onFail: () => Promise<void>;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const run = (fn: () => Promise<void>) => async () => {
    setBusy(true);
    await fn();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Test payment</DialogTitle>
          <DialogDescription>
            Development mode: no money moves. Razorpay Checkout opens here once live keys are set.
          </DialogDescription>
        </DialogHeader>
        <p className="text-2xl font-semibold">{formatINR(amountPaise)}</p>
        <DialogFooter className="gap-2 sm:justify-start">
          <Button disabled={busy} onClick={run(onSucceed)}>
            Pay successfully
          </Button>
          <Button variant="outline" disabled={busy} onClick={run(onFail)}>
            Fail payment
          </Button>
          <Button variant="ghost" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
