"use client";

import { useActionState, useEffect, useRef } from "react";
import { Field } from "@/components/admin/form-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { INDIAN_STATES } from "@/lib/india";
import { saveAddress, type AddressFormState } from "@/server/actions/addresses";

export type AddressValues = {
  id?: string;
  fullName: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
};

const initialState: AddressFormState = { ok: false };

/** Add or edit a delivery address. Calls onSaved with the address id. */
export function AddressForm({
  address,
  onSaved,
  onCancel,
  submitLabel = "Save address",
}: {
  address?: AddressValues;
  onSaved?: (addressId: string) => void;
  onCancel?: () => void;
  submitLabel?: string;
}) {
  const [state, action, pending] = useActionState(saveAddress, initialState);
  const errors = state.fieldErrors;
  const handled = useRef<AddressFormState | null>(null);

  useEffect(() => {
    if (state.ok && state.addressId && handled.current !== state) {
      handled.current = state;
      onSaved?.(state.addressId);
    }
  }, [state, onSaved]);

  const input = (name: keyof AddressValues, props: React.ComponentProps<typeof Input> = {}) => (
    <Input
      id={`address-${name}`}
      name={name}
      defaultValue={(address?.[name] as string | null | undefined) ?? ""}
      aria-invalid={Boolean(errors?.[name])}
      aria-describedby={errors?.[name] ? `address-${name}-error` : undefined}
      {...props}
    />
  );

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2" noValidate>
      {address?.id && <input type="hidden" name="id" value={address.id} />}
      <Field label="Full name" htmlFor="address-fullName" errors={errors?.fullName}>
        {input("fullName", { autoComplete: "name", required: true, maxLength: 80 })}
      </Field>
      <Field label="Mobile number" htmlFor="address-phone" errors={errors?.phone} hint="For delivery updates">
        {input("phone", { autoComplete: "tel-national", inputMode: "tel", required: true })}
      </Field>
      <Field
        label="House number, building and street"
        htmlFor="address-line1"
        errors={errors?.line1}
        className="sm:col-span-2"
      >
        {input("line1", { autoComplete: "address-line1", required: true, maxLength: 120 })}
      </Field>
      <Field label="Area or locality (optional)" htmlFor="address-line2" errors={errors?.line2}>
        {input("line2", { autoComplete: "address-line2", maxLength: 120 })}
      </Field>
      <Field label="Landmark (optional)" htmlFor="address-landmark" errors={errors?.landmark}>
        {input("landmark", { maxLength: 80 })}
      </Field>
      <Field label="City" htmlFor="address-city" errors={errors?.city}>
        {input("city", { autoComplete: "address-level2", required: true, maxLength: 60 })}
      </Field>
      <Field label="PIN code" htmlFor="address-pincode" errors={errors?.pincode}>
        {input("pincode", {
          autoComplete: "postal-code",
          inputMode: "numeric",
          required: true,
          maxLength: 7,
        })}
      </Field>
      <Field label="State" htmlFor="address-state" errors={errors?.state} className="sm:col-span-2">
        <select
          id="address-state"
          name="state"
          defaultValue={address?.state ?? ""}
          required
          autoComplete="address-level1"
          aria-invalid={Boolean(errors?.state)}
          className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive"
        >
          <option value="" disabled>
            Choose a state
          </option>
          {INDIAN_STATES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </Field>

      {state.message && !state.ok && (
        <p className="text-sm text-destructive sm:col-span-2" role="alert">
          {state.message}
        </p>
      )}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
