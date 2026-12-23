"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/lib/action-result";
import { requireUser } from "@/lib/session";
import { addressSchema } from "@/lib/validators/address";
import {
  createAddress,
  deleteAddress,
  setDefaultAddress,
  updateAddress,
} from "@/server/addresses";

export type AddressFormState = FormState & { addressId?: string };

const FIELDS = ["fullName", "phone", "line1", "line2", "landmark", "city", "state", "pincode"] as const;

export async function saveAddress(
  _prev: AddressFormState,
  formData: FormData,
): Promise<AddressFormState> {
  const user = await requireUser();
  const parsed = addressSchema.safeParse(
    Object.fromEntries(FIELDS.map((key) => [key, String(formData.get(key) ?? "")])),
  );
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please fix the highlighted fields.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }

  const id = String(formData.get("id") ?? "");
  const result = id
    ? await updateAddress(user.id, id, parsed.data)
    : await createAddress(user.id, parsed.data);
  if (!result.ok) return { ok: false, message: result.error };

  refresh();
  return { ok: true, message: "Address saved.", addressId: result.address.id };
}

const isId = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= 64;

export async function removeAddress(id: unknown): Promise<void> {
  const user = await requireUser();
  if (!isId(id)) return;
  await deleteAddress(user.id, id);
  refresh();
}

export async function makeDefaultAddress(id: unknown): Promise<void> {
  const user = await requireUser();
  if (!isId(id)) return;
  await setDefaultAddress(user.id, id);
  refresh();
}
