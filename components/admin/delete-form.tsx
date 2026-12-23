"use client";

import { useFormStatus } from "react-dom";
import { Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="destructive" disabled={pending}>
      <Trash2Icon />
      {pending ? "Deleting…" : label}
    </Button>
  );
}

/** Delete button that asks for confirmation, then calls a Server Action. */
export function DeleteForm({
  action,
  id,
  label = "Delete",
  confirmText,
}: {
  action: (formData: FormData) => Promise<void>;
  id: string;
  label?: string;
  confirmText: string;
}) {
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (!window.confirm(confirmText)) event.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <SubmitButton label={label} />
    </form>
  );
}
