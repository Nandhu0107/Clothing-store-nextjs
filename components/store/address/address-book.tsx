"use client";

import { useState, useTransition } from "react";
import { PlusIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { makeDefaultAddress, removeAddress } from "@/server/actions/addresses";
import { AddressForm, type AddressValues } from "./address-form";
import { AddressText } from "./address-text";

type SavedAddress = AddressValues & { id: string; isDefault: boolean };

/** The account page list of saved addresses with add, edit, delete. */
export function AddressBook({ addresses }: { addresses: SavedAddress[] }) {
  const [editing, setEditing] = useState<string | "new" | null>(
    addresses.length === 0 ? "new" : null,
  );
  const [pending, startTransition] = useTransition();
  const close = () => setEditing(null);

  return (
    <div className="flex flex-col gap-4">
      {addresses.map((address) =>
        editing === address.id ? (
          <div key={address.id} className="rounded-lg border bg-card p-4">
            <AddressForm address={address} onSaved={close} onCancel={close} />
          </div>
        ) : (
          <div
            key={address.id}
            className="flex flex-wrap items-start justify-between gap-4 rounded-lg border bg-card p-4"
          >
            <div className="flex flex-col gap-2">
              {address.isDefault && <Badge variant="secondary">Default</Badge>}
              <AddressText address={address} />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditing(address.id)}>
                Edit
              </Button>
              {!address.isDefault && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  onClick={() => startTransition(() => makeDefaultAddress(address.id))}
                >
                  Make default
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                disabled={pending}
                aria-label={`Delete address of ${address.fullName}, ${address.line1}`}
                onClick={() => {
                  if (confirm("Delete this address?")) {
                    startTransition(() => removeAddress(address.id));
                  }
                }}
              >
                Delete
              </Button>
            </div>
          </div>
        ),
      )}

      {editing === "new" ? (
        <div className="rounded-lg border bg-card p-4">
          <h2 className="mb-4 font-medium">New address</h2>
          <AddressForm onSaved={close} onCancel={addresses.length ? close : undefined} />
        </div>
      ) : (
        <Button variant="outline" className="self-start" onClick={() => setEditing("new")}>
          <PlusIcon />
          Add a new address
        </Button>
      )}
    </div>
  );
}
