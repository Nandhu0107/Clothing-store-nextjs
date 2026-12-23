"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { AddressForm, type AddressValues } from "@/components/store/address/address-form";
import { AddressText } from "@/components/store/address/address-text";
import { LineImage } from "@/components/store/shopper/bag-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { STORE_NAME } from "@/lib/config";
import { formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  confirmPayment,
  fakeGatewayPay,
  previewCheckout,
  startCheckout,
} from "@/server/actions/checkout";
import type { CheckoutQuote, PaymentStart } from "@/server/checkout";
import { FakePaymentDialog } from "./fake-payment-dialog";
import { openRazorpay } from "./payment-window";

type Method = "PREPAID" | "COD";
type SavedAddress = AddressValues & { id: string; isDefault: boolean };

const PRICE_CHANGED = "Prices have changed. Please check your order again.";

export function CheckoutView({
  addresses,
  initialQuote,
  initialMethod,
  customer,
}: {
  addresses: SavedAddress[];
  initialQuote: CheckoutQuote;
  initialMethod: Method;
  customer: { name: string; email: string };
}) {
  const router = useRouter();
  const [quote, setQuote] = useState(initialQuote);
  const [method, setMethod] = useState<Method>(initialMethod);
  const [addressId, setAddressId] = useState<string | null>(
    addresses.find((a) => a.isDefault)?.id ?? addresses[0]?.id ?? null,
  );
  const [addingAddress, setAddingAddress] = useState(addresses.length === 0);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [fakePayment, setFakePayment] = useState<(PaymentStart & { orderId: string }) | null>(null);
  const [quoting, startQuoting] = useTransition();
  const [placing, setPlacing] = useState(false);

  const address = addresses.find((a) => a.id === addressId) ?? null;
  const { totals, cart } = quote;
  const busy = quoting || placing;

  function requote(next: { method?: Method; coupon?: string | null }) {
    const paymentMethod = next.method ?? method;
    const couponCode = next.coupon === undefined ? appliedCoupon : next.coupon;
    startQuoting(async () => {
      const fresh = await previewCheckout({ paymentMethod, couponCode });
      setQuote(fresh);
      if (couponCode && fresh.coupon && "error" in fresh.coupon) {
        setCouponError(fresh.coupon.error);
        setAppliedCoupon(null);
      } else if (couponCode && fresh.coupon) {
        setCouponError(null);
        setAppliedCoupon(fresh.coupon.code);
      }
    });
  }

  async function finishPayment(orderId: string, gatewayOrderId: string, paymentId: string, signature: string) {
    const result = await confirmPayment({ gatewayOrderId, paymentId, signature });
    if (result.ok) {
      router.push(`/order/${result.orderId}`);
    } else {
      toast.error(result.error);
      router.push(`/order/${orderId}`);
    }
  }

  function paymentClosed() {
    setFakePayment(null);
    setPlacing(false);
    toast("Payment cancelled. Your bag is saved.");
  }

  async function placeOrder() {
    if (!address) {
      toast.error("Choose a delivery address.");
      return;
    }
    setPlacing(true);
    const result = await startCheckout({
      addressId: address.id,
      couponCode: appliedCoupon,
      paymentMethod: method,
      expectedTotalPaise: totals.totalPaise,
    });
    if (!result.ok) {
      toast.error(result.error);
      setPlacing(false);
      if (result.error === PRICE_CHANGED) requote({});
      return;
    }
    if (!result.payment) {
      router.push(`/order/${result.orderId}`);
      return;
    }
    const payment = result.payment;
    if (payment.kind === "fake") {
      setFakePayment({ ...payment, orderId: result.orderId });
      return;
    }
    try {
      const success = await openRazorpay({
        keyId: payment.keyId,
        gatewayOrderId: payment.gatewayOrderId,
        amountPaise: payment.amountPaise,
        storeName: STORE_NAME,
        description: `Order #${result.orderNumber}`,
        prefill: { name: address.fullName, email: customer.email, contact: address.phone },
        onAttemptFailed: (message) => toast.error(`${message} You can try again.`),
      });
      if (success) {
        await finishPayment(result.orderId, payment.gatewayOrderId, success.paymentId, success.signature);
      } else {
        paymentClosed();
      }
    } catch {
      toast.error("The payment window didn't open. Check your connection and try again.");
      setPlacing(false);
    }
  }

  const codBlocked = !quote.cod.ok;
  const canPay =
    Boolean(address) &&
    cart.canCheckout &&
    !busy &&
    (method === "COD" ? !codBlocked : quote.onlinePayment);

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_24rem] lg:items-start">
      <div className="flex flex-col gap-8">
        {/* ── Address ── */}
        <section aria-labelledby="address-heading" className="flex flex-col gap-4">
          <h2 id="address-heading" className="text-lg font-semibold">
            1. Delivery address
          </h2>
          {addresses.length > 0 && (
            <fieldset className="flex flex-col gap-3">
              <legend className="sr-only">Choose a delivery address</legend>
              {addresses.map((a) => (
                <label
                  key={a.id}
                  className={cn(
                    "flex cursor-pointer gap-3 rounded-lg border bg-card p-4",
                    a.id === addressId && "border-foreground",
                  )}
                >
                  <input
                    type="radio"
                    name="address"
                    value={a.id}
                    checked={a.id === addressId}
                    onChange={() => setAddressId(a.id)}
                    className="mt-1 size-4 accent-foreground"
                  />
                  <AddressText address={a} />
                </label>
              ))}
            </fieldset>
          )}
          {addingAddress ? (
            <div className="rounded-lg border bg-card p-4">
              <h3 className="mb-4 font-medium">New address</h3>
              <AddressForm
                submitLabel="Save and deliver here"
                onSaved={(id) => {
                  setAddressId(id);
                  setAddingAddress(false);
                }}
                onCancel={addresses.length ? () => setAddingAddress(false) : undefined}
              />
            </div>
          ) : (
            <Button variant="outline" className="self-start" onClick={() => setAddingAddress(true)}>
              Add a new address
            </Button>
          )}
        </section>

        {/* ── Payment ── */}
        <section aria-labelledby="payment-heading" className="flex flex-col gap-4">
          <h2 id="payment-heading" className="text-lg font-semibold">
            2. Payment
          </h2>
          <fieldset className="flex flex-col gap-3" disabled={busy}>
            <legend className="sr-only">Choose how to pay</legend>
            <PaymentOption
              value="PREPAID"
              checked={method === "PREPAID"}
              disabled={!quote.onlinePayment}
              title="Pay online"
              detail={
                quote.onlinePayment
                  ? "UPI, cards, net banking and wallets, through Razorpay."
                  : "Online payment is being set up. Please choose cash on delivery."
              }
              onSelect={() => {
                setMethod("PREPAID");
                requote({ method: "PREPAID" });
              }}
            />
            <PaymentOption
              value="COD"
              checked={method === "COD"}
              disabled={codBlocked}
              title="Cash on delivery"
              detail={
                quote.cod.ok
                  ? "Pay in cash when your order arrives."
                  : quote.cod.reason
              }
              onSelect={() => {
                setMethod("COD");
                requote({ method: "COD" });
              }}
            />
          </fieldset>
        </section>
      </div>

      {/* ── Summary ── */}
      <section aria-labelledby="summary-heading" className="flex flex-col gap-4 rounded-lg border bg-card p-5">
        <h2 id="summary-heading" className="text-lg font-semibold">
          Order summary
        </h2>
        <ul className="flex flex-col gap-3">
          {cart.lines.map((line) => (
            <li key={line.variantId} className="flex gap-3 text-sm">
              <LineImage line={line} className="w-12" />
              <div className="flex-1">
                <p className="font-medium">{line.productName}</p>
                <p className="text-muted-foreground">
                  {line.color} · {line.size} · Qty {line.quantity}
                </p>
              </div>
              <p className="tabular-nums">{formatINR(line.lineTotalPaise)}</p>
            </li>
          ))}
        </ul>

        <form
          className="flex flex-col gap-2 border-t pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (couponInput.trim()) requote({ coupon: couponInput });
          }}
        >
          <Label htmlFor="coupon">Coupon code</Label>
          {appliedCoupon ? (
            <div className="flex items-center justify-between rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
              <span>{appliedCoupon} applied</span>
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto px-0"
                disabled={busy}
                onClick={() => {
                  setAppliedCoupon(null);
                  setCouponInput("");
                  requote({ coupon: null });
                }}
              >
                Remove
              </Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <Input
                id="coupon"
                value={couponInput}
                onChange={(e) => {
                  setCouponInput(e.target.value);
                  setCouponError(null);
                }}
                autoCapitalize="characters"
                aria-invalid={Boolean(couponError)}
                aria-describedby={couponError ? "coupon-error" : undefined}
              />
              <Button type="submit" variant="outline" disabled={busy || !couponInput.trim()}>
                Apply
              </Button>
            </div>
          )}
          {couponError && (
            <p id="coupon-error" className="text-sm text-destructive">
              {couponError}
            </p>
          )}
        </form>

        <dl className="flex flex-col gap-2 border-t pt-4 text-sm" aria-busy={quoting}>
          <Row label="Items" value={formatINR(totals.subtotalPaise)} />
          {totals.discountPaise > 0 && (
            <Row label="Coupon discount" value={`−${formatINR(totals.discountPaise)}`} accent />
          )}
          <Row label="Delivery" value={totals.shippingPaise ? formatINR(totals.shippingPaise) : "Free"} />
          {totals.codFeePaise > 0 && <Row label="Cash on delivery fee" value={formatINR(totals.codFeePaise)} />}
          <div className="mt-1 flex justify-between border-t pt-3 text-base font-semibold">
            <dt>Total</dt>
            <dd className="tabular-nums" data-testid="order-total">
              {formatINR(totals.totalPaise)}
            </dd>
          </div>
        </dl>
        <p className="text-xs text-muted-foreground">Prices include GST.</p>

        {!cart.canCheckout && (
          <p className="text-sm text-destructive">
            Some items need your attention. <Link href="/cart" className="underline">Back to your bag</Link>
          </p>
        )}
        <Button size="lg" disabled={!canPay} onClick={placeOrder}>
          {placing
            ? "Placing your order…"
            : method === "COD"
              ? `Place order · ${formatINR(totals.totalPaise)}`
              : `Pay ${formatINR(totals.totalPaise)}`}
        </Button>
        {!address && <p className="text-sm text-muted-foreground">Add a delivery address to continue.</p>}
      </section>

      {fakePayment && (
        <FakePaymentDialog
          amountPaise={fakePayment.amountPaise}
          onCancel={paymentClosed}
          onFail={async () => {
            await fakeGatewayPay(fakePayment.gatewayOrderId, "fail");
            setFakePayment(null);
            setPlacing(false);
            toast.error("Test payment failed. You can try again.");
          }}
          onSucceed={async () => {
            const result = await fakeGatewayPay(fakePayment.gatewayOrderId, "success");
            if (!result.ok) {
              toast.error("The test payment couldn't be signed.");
              setFakePayment(null);
              setPlacing(false);
              return;
            }
            await finishPayment(fakePayment.orderId, fakePayment.gatewayOrderId, result.paymentId, result.signature);
          }}
        />
      )}
    </div>
  );
}

function PaymentOption(props: {
  value: Method;
  checked: boolean;
  disabled: boolean;
  title: string;
  detail: string;
  onSelect: () => void;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer gap-3 rounded-lg border bg-card p-4",
        props.checked && "border-foreground",
        props.disabled && "cursor-not-allowed opacity-60",
      )}
    >
      <input
        type="radio"
        name="payment"
        value={props.value}
        checked={props.checked}
        disabled={props.disabled}
        onChange={props.onSelect}
        className="mt-1 size-4 accent-foreground"
      />
      <span className="flex flex-col gap-0.5">
        <span className="font-medium">{props.title}</span>
        <span className="text-sm text-muted-foreground">{props.detail}</span>
      </span>
    </label>
  );
}

function Row({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={cn("flex justify-between", accent && "text-emerald-700 dark:text-emerald-400")}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
