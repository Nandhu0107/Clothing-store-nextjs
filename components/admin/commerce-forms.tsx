"use client";

import { useActionState } from "react";
import { Field, FormMessage } from "@/components/admin/form-parts";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { INDIAN_STATES } from "@/lib/india";
import { initialFormState } from "@/lib/action-result";
import { saveCouponAction, saveSettingsAction } from "@/server/actions/admin/commerce";
import { saveBusinessSettingsAction } from "@/server/actions/admin/orders";

const selectClass =
  "h-9 w-full rounded-md border border-input bg-card px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

export type CouponFormValues = {
  id?: string;
  code: string;
  description: string;
  type: "PERCENT" | "FLAT";
  value: string;
  minOrder: string;
  maxDiscount: string;
  usageLimit: string;
  perUserLimit: string;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
};

export function CouponForm({ coupon }: { coupon?: CouponFormValues }) {
  const [state, action, pending] = useActionState(saveCouponAction, initialFormState);
  const errors = state.fieldErrors;
  const field = (name: keyof CouponFormValues, props: React.ComponentProps<typeof Input> = {}) => (
    <Input
      id={name}
      name={name}
      defaultValue={(coupon?.[name] as string | undefined) ?? ""}
      aria-invalid={Boolean(errors?.[name])}
      {...props}
    />
  );

  return (
    <form action={action} className="grid max-w-2xl gap-5 sm:grid-cols-2">
      {coupon?.id && <input type="hidden" name="id" value={coupon.id} />}
      <Field label="Code" htmlFor="code" errors={errors?.code} hint="Shoppers type this at checkout">
        {field("code", { required: true, maxLength: 20, className: "uppercase" })}
      </Field>
      <Field label="Description (optional)" htmlFor="description" errors={errors?.description}>
        {field("description", { maxLength: 120 })}
      </Field>
      <Field label="Discount type" htmlFor="type">
        <select id="type" name="type" defaultValue={coupon?.type ?? "PERCENT"} className={selectClass}>
          <option value="PERCENT">Percentage off</option>
          <option value="FLAT">Fixed amount off (₹)</option>
        </select>
      </Field>
      <Field label="Value" htmlFor="value" errors={errors?.value} hint="Percent (1–90) or rupees">
        {field("value", { required: true, inputMode: "decimal" })}
      </Field>
      <Field label="Minimum order (₹)" htmlFor="minOrder" errors={errors?.minOrder}>
        {field("minOrder", { inputMode: "decimal", placeholder: "0" })}
      </Field>
      <Field label="Maximum discount (₹, optional)" htmlFor="maxDiscount" errors={errors?.maxDiscount}>
        {field("maxDiscount", { inputMode: "decimal" })}
      </Field>
      <Field label="Total uses (optional)" htmlFor="usageLimit" errors={errors?.usageLimit}>
        {field("usageLimit", { inputMode: "numeric" })}
      </Field>
      <Field label="Uses per shopper (optional)" htmlFor="perUserLimit" errors={errors?.perUserLimit}>
        {field("perUserLimit", { inputMode: "numeric" })}
      </Field>
      <Field label="Starts (India time, optional)" htmlFor="startsAt" errors={errors?.startsAt}>
        {field("startsAt", { type: "datetime-local" })}
      </Field>
      <Field label="Ends (India time, optional)" htmlFor="endsAt" errors={errors?.endsAt}>
        {field("endsAt", { type: "datetime-local" })}
      </Field>
      <div className="flex items-center gap-2 sm:col-span-2">
        <Checkbox id="isActive" name="isActive" defaultChecked={coupon?.isActive ?? true} />
        <Label htmlFor="isActive">Active</Label>
      </div>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : coupon?.id ? "Save changes" : "Create coupon"}
        </Button>
        <FormMessage ok={state.ok} message={state.message} />
      </div>
    </form>
  );
}

export type SettingsFormValues = {
  freeShippingThreshold: string;
  flatShippingFee: string;
  codEnabled: boolean;
  codMaxOrder: string;
  codFee: string;
};

export function SettingsForm({ settings }: { settings: SettingsFormValues }) {
  const [state, action, pending] = useActionState(saveSettingsAction, initialFormState);
  const errors = state.fieldErrors;
  const money = (name: Exclude<keyof SettingsFormValues, "codEnabled">) => (
    <Input
      id={name}
      name={name}
      defaultValue={settings[name]}
      inputMode="decimal"
      required
      aria-invalid={Boolean(errors?.[name])}
    />
  );

  return (
    <form action={action} className="flex max-w-xl flex-col gap-8">
      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-3 font-semibold">Delivery</legend>
        <Field label="Free delivery from (₹)" htmlFor="freeShippingThreshold" errors={errors?.freeShippingThreshold} hint="Order value after coupons">
          {money("freeShippingThreshold")}
        </Field>
        <Field label="Delivery fee below that (₹)" htmlFor="flatShippingFee" errors={errors?.flatShippingFee}>
          {money("flatShippingFee")}
        </Field>
      </fieldset>
      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-3 font-semibold">Cash on delivery</legend>
        <div className="flex items-center gap-2 sm:col-span-2">
          <Checkbox id="codEnabled" name="codEnabled" defaultChecked={settings.codEnabled} />
          <Label htmlFor="codEnabled">Offer cash on delivery</Label>
        </div>
        <Field label="Maximum order for COD (₹)" htmlFor="codMaxOrder" errors={errors?.codMaxOrder}>
          {money("codMaxOrder")}
        </Field>
        <Field label="COD fee (₹)" htmlFor="codFee" errors={errors?.codFee}>
          {money("codFee")}
        </Field>
      </fieldset>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save settings"}
        </Button>
        <FormMessage ok={state.ok} message={state.message} />
      </div>
    </form>
  );
}

export type BusinessFormValues = Record<
  | "legalName" | "gstin" | "storeState" | "address" | "contactEmail" | "contactPhone" | "grievanceOfficer"
  | "pickupPincode" | "pickupLocation" | "returnWindowDays" | "parcelLengthCm" | "parcelBreadthCm" | "parcelHeightCm",
  string
>;

export function BusinessForm({ values }: { values: BusinessFormValues }) {
  const [state, action, pending] = useActionState(saveBusinessSettingsAction, initialFormState);
  const errors = state.fieldErrors;
  const input = (name: keyof BusinessFormValues, props: React.ComponentProps<typeof Input> = {}) => (
    <Input id={name} name={name} defaultValue={values[name]} aria-invalid={Boolean(errors?.[name])} {...props} />
  );

  return (
    <form action={action} className="flex max-w-2xl flex-col gap-8">
      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-3 font-semibold">Business (invoices and policy pages)</legend>
        <Field label="Legal business name" htmlFor="legalName" errors={errors?.legalName}>
          {input("legalName", { required: true })}
        </Field>
        <Field label="GSTIN (optional)" htmlFor="gstin" errors={errors?.gstin} hint="15 characters, e.g. 29ABCDE1234F1Z5">
          {input("gstin", { maxLength: 15, className: "uppercase" })}
        </Field>
        <Field label="State" htmlFor="storeState" errors={errors?.storeState} hint="Decides CGST + SGST or IGST">
          <select id="storeState" name="storeState" defaultValue={values.storeState} className={selectClass} required>
            <option value="">Choose…</option>
            {INDIAN_STATES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <Field label="Contact email" htmlFor="contactEmail" errors={errors?.contactEmail}>
          {input("contactEmail", { type: "email", required: true })}
        </Field>
        <div className="sm:col-span-2">
          <Field label="Registered address" htmlFor="address" errors={errors?.address}>
            <Textarea id="address" name="address" rows={3} defaultValue={values.address} required />
          </Field>
        </div>
        <Field label="Contact phone" htmlFor="contactPhone" errors={errors?.contactPhone}>
          {input("contactPhone", { inputMode: "tel", required: true })}
        </Field>
        <Field label="Grievance officer" htmlFor="grievanceOfficer" errors={errors?.grievanceOfficer} hint="Required by India's e-commerce rules">
          {input("grievanceOfficer", { required: true })}
        </Field>
      </fieldset>
      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-3 font-semibold">Shipping and returns</legend>
        <Field label="Pickup PIN code" htmlFor="pickupPincode" errors={errors?.pickupPincode} hint="Used for delivery checks">
          {input("pickupPincode", { inputMode: "numeric", maxLength: 6, required: true })}
        </Field>
        <Field label="Shiprocket pickup location name" htmlFor="pickupLocation" errors={errors?.pickupLocation} hint="As named in Shiprocket">
          {input("pickupLocation", { required: true })}
        </Field>
        <Field label="Return window (days)" htmlFor="returnWindowDays" errors={errors?.returnWindowDays} hint="0 turns returns off">
          {input("returnWindowDays", { inputMode: "numeric", required: true })}
        </Field>
        <div className="grid grid-cols-3 gap-2 sm:col-span-2">
          <Field label="Parcel length (cm)" htmlFor="parcelLengthCm" errors={errors?.parcelLengthCm}>
            {input("parcelLengthCm", { inputMode: "numeric", required: true })}
          </Field>
          <Field label="Width (cm)" htmlFor="parcelBreadthCm" errors={errors?.parcelBreadthCm}>
            {input("parcelBreadthCm", { inputMode: "numeric", required: true })}
          </Field>
          <Field label="Height (cm)" htmlFor="parcelHeightCm" errors={errors?.parcelHeightCm}>
            {input("parcelHeightCm", { inputMode: "numeric", required: true })}
          </Field>
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save business details"}
        </Button>
        <FormMessage ok={state.ok} message={state.message} />
      </div>
    </form>
  );
}
