"use client";

import { useActionState, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { initialFormState, type FormState } from "@/lib/action-result";
import { RETURN_REASONS } from "@/lib/returns";
import { requestMyReturn } from "@/server/actions/orders";

const selectClass =
  "h-9 w-full rounded-md border border-input bg-card px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

export function ReturnRequestForm({
  item,
  options,
  deadline,
}: {
  item: { id: string; productName: string; quantity: number };
  options: { id: string; size: string; color: string; stock: number }[];
  deadline: string;
}) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<"RETURN" | "EXCHANGE">("RETURN");
  const [state, action, pending] = useActionState(
    async (prev: FormState, formData: FormData) => {
      const result = await requestMyReturn(prev, formData);
      // The page refreshes and this button goes away, so confirm with a toast.
      if (result.ok) {
        toast.success(result.message);
        setOpen(false);
      }
      return result;
    },
    initialFormState,
  );
  const inStock = options.filter((o) => o.stock > 0);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Return or exchange
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Return or exchange</DialogTitle>
          <DialogDescription>
            {item.productName}. You can ask until {deadline}.
          </DialogDescription>
        </DialogHeader>
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="orderItemId" value={item.id} />
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">
              What would you like?
            </legend>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="type"
                value="RETURN"
                checked={type === "RETURN"}
                onChange={() => setType("RETURN")}
                className="accent-foreground"
              />
              Return it for a refund
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="type"
                value="EXCHANGE"
                checked={type === "EXCHANGE"}
                disabled={inStock.length === 0}
                onChange={() => setType("EXCHANGE")}
                className="accent-foreground"
              />
              Exchange for another size
              {inStock.length === 0 ? " (none in stock)" : ""}
            </label>
          </fieldset>
          {type === "EXCHANGE" && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="exchangeVariantId">New size</Label>
              <select
                id="exchangeVariantId"
                name="exchangeVariantId"
                className={selectClass}
                required
              >
                {inStock.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.color} · {o.size}
                  </option>
                ))}
              </select>
            </div>
          )}
          {item.quantity > 1 && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="quantity">How many</Label>
              <select
                id="quantity"
                name="quantity"
                className={selectClass}
                defaultValue={item.quantity}
              >
                {Array.from({ length: item.quantity }, (_, i) => i + 1).map(
                  (n) => (
                    <option key={n}>{n}</option>
                  ),
                )}
              </select>
            </div>
          )}
          <div className="flex flex-col gap-2">
            <Label htmlFor="reason">Reason</Label>
            <select
              id="reason"
              name="reason"
              className={selectClass}
              required
              defaultValue=""
            >
              <option value="" disabled>
                Choose a reason
              </option>
              {RETURN_REASONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="details">Anything else? (optional)</Label>
            <Textarea id="details" name="details" maxLength={1000} rows={3} />
          </div>
          {!state.ok && state.message && (
            <p role="alert" className="text-sm text-destructive">
              {state.message}
            </p>
          )}
          <Button type="submit" disabled={pending}>
            {pending ? "Sending…" : "Send request"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
