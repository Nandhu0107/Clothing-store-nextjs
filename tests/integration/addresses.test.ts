import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import type { AddressInput } from "@/lib/validators/address";
import {
  createAddress,
  deleteAddress,
  getAddress,
  listAddresses,
  setDefaultAddress,
  updateAddress,
} from "@/server/addresses";
import { createFixtures } from "./fixtures";

let fx: Awaited<ReturnType<typeof createFixtures>>;

beforeAll(async () => {
  fx = await createFixtures();
});

afterAll(async () => {
  await fx.cleanup();
  await db.$disconnect();
});

const home: AddressInput = {
  fullName: "Asha Verma",
  phone: "9876543210",
  line1: "12, MG Road",
  line2: null,
  landmark: null,
  city: "Bengaluru",
  state: "Karnataka",
  pincode: "560001",
};
const office: AddressInput = { ...home, line1: "4th floor, Tech Park", pincode: "560103" };

describe("addresses", () => {
  it("makes the first address the default", async () => {
    const userId = await fx.createUser();
    const first = await createAddress(userId, home);
    const second = await createAddress(userId, office);
    expect(first.ok && first.address.isDefault).toBe(true);
    expect(second.ok && second.address.isDefault).toBe(false);
    // Default first, then newest.
    expect((await listAddresses(userId)).map((a) => a.line1)).toEqual([home.line1, office.line1]);
  });

  it("keeps exactly one default", async () => {
    const userId = await fx.createUser();
    await createAddress(userId, home);
    const second = await createAddress(userId, office);
    if (!second.ok) throw new Error("create failed");
    await setDefaultAddress(userId, second.address.id);
    const defaults = (await listAddresses(userId)).filter((a) => a.isDefault);
    expect(defaults.map((a) => a.id)).toEqual([second.address.id]);
  });

  it("promotes another address when the default is deleted", async () => {
    const userId = await fx.createUser();
    const first = await createAddress(userId, home);
    await createAddress(userId, office);
    if (!first.ok) throw new Error("create failed");
    await deleteAddress(userId, first.address.id);
    const left = await listAddresses(userId);
    expect(left).toHaveLength(1);
    expect(left[0]!.isDefault).toBe(true);
  });

  it("updates an address", async () => {
    const userId = await fx.createUser();
    const created = await createAddress(userId, home);
    if (!created.ok) throw new Error("create failed");
    const updated = await updateAddress(userId, created.address.id, { ...home, city: "Mysuru" });
    expect(updated.ok).toBe(true);
    expect((await getAddress(userId, created.address.id))?.city).toBe("Mysuru");
  });

  it("allows up to 10 addresses", async () => {
    const userId = await fx.createUser();
    for (let i = 0; i < 10; i++) await createAddress(userId, home);
    expect(await createAddress(userId, home)).toEqual({
      ok: false,
      error: "You can save up to 10 addresses.",
    });
  });

  it("never reads or changes another shopper's address", async () => {
    const owner = await fx.createUser();
    const other = await fx.createUser();
    const created = await createAddress(owner, home);
    if (!created.ok) throw new Error("create failed");
    const id = created.address.id;

    expect(await getAddress(other, id)).toBeNull();
    expect(await updateAddress(other, id, { ...home, city: "Hacked" })).toEqual({
      ok: false,
      error: "That address wasn't found.",
    });
    await deleteAddress(other, id);
    await setDefaultAddress(other, id);
    const stored = await getAddress(owner, id);
    expect(stored?.city).toBe("Bengaluru");
    expect(await listAddresses(other)).toEqual([]);
  });
});
