import "server-only";
import type { Address } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { AddressInput } from "@/lib/validators/address";

// A shopper's saved delivery addresses. Every query is scoped by userId, so an
// id from another account behaves like an id that doesn't exist.

export const MAX_ADDRESSES = 10;

export type AddressResult = { ok: true; address: Address } | { ok: false; error: string };

const NOT_FOUND = { ok: false, error: "That address wasn't found." } as const;

/** Default first, then newest first. */
export async function listAddresses(userId: string): Promise<Address[]> {
  return db.address.findMany({
    where: { userId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });
}

export async function getAddress(userId: string, id: string): Promise<Address | null> {
  return db.address.findFirst({ where: { id, userId } });
}

export async function createAddress(userId: string, input: AddressInput): Promise<AddressResult> {
  return db.$transaction(async (tx) => {
    const count = await tx.address.count({ where: { userId } });
    if (count >= MAX_ADDRESSES) {
      return { ok: false, error: `You can save up to ${MAX_ADDRESSES} addresses.` };
    }
    const address = await tx.address.create({
      data: { ...input, userId, isDefault: count === 0 },
    });
    return { ok: true, address };
  });
}

export async function updateAddress(
  userId: string,
  id: string,
  input: AddressInput,
): Promise<AddressResult> {
  const { count } = await db.address.updateMany({ where: { id, userId }, data: input });
  if (count === 0) return NOT_FOUND;
  return { ok: true, address: (await getAddress(userId, id))! };
}

export async function deleteAddress(userId: string, id: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const removed = await tx.address.findFirst({ where: { id, userId }, select: { isDefault: true } });
    if (!removed) return;
    await tx.address.delete({ where: { id } });
    if (removed.isDefault) {
      const next = await tx.address.findFirst({ where: { userId }, orderBy: { createdAt: "desc" } });
      if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
    }
  });
}

export async function setDefaultAddress(userId: string, id: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const target = await tx.address.findFirst({ where: { id, userId }, select: { id: true } });
    if (!target) return;
    await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
    await tx.address.update({ where: { id }, data: { isDefault: true } });
  });
}
