"use client";

import { useState, useTransition } from "react";
import { TruckIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { checkDeliveryAction } from "@/server/actions/orders";

export function DeliveryCheck() {
  const [pincode, setPincode] = useState("");
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex max-w-md flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => setResult(await checkDeliveryAction(pincode)));
      }}
    >
      <label htmlFor="delivery-pincode" className="flex items-center gap-2 text-sm font-medium">
        <TruckIcon className="size-4" aria-hidden />
        Check delivery
      </label>
      <div className="flex gap-2">
        <Input
          id="delivery-pincode"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={7}
          placeholder="PIN code"
          value={pincode}
          onChange={(e) => {
            setPincode(e.target.value);
            setResult(null);
          }}
        />
        <Button type="submit" variant="outline" disabled={pending || pincode.trim().length < 6}>
          {pending ? "Checking…" : "Check"}
        </Button>
      </div>
      {result && (
        <p role="status" className={cn("text-sm", result.ok ? "text-emerald-700 dark:text-emerald-400" : "text-destructive")}>
          {result.message}
        </p>
      )}
    </form>
  );
}
