"use client";

import { useActionState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { initialFormState, type FormState } from "@/lib/action-result";
import { cn } from "@/lib/utils";

/**
 * A one-button form for a Server Action that returns FormState: hidden
 * fields and an optional confirm prompt. Success shows as a toast, because
 * the action usually refreshes the page and this button may be gone after it
 * (e.g. "Mark as packed"); errors show under the button, which stays.
 */
export function ActionButton({
  action,
  fields,
  label,
  pendingLabel,
  confirm,
  variant = "default",
  className,
  children,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  fields: Record<string, string>;
  label: string;
  pendingLabel?: string;
  confirm?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  className?: string;
  /** Extra visible fields, shown above the button. */
  children?: React.ReactNode;
}) {
  const [state, formAction, pending] = useActionState(
    async (prev: FormState, formData: FormData) => {
      const result = await action(prev, formData);
      if (result.ok && result.message) toast.success(result.message);
      return result;
    },
    initialFormState,
  );
  return (
    <form
      action={formAction}
      className={cn("flex flex-col gap-1", className)}
      onSubmit={(event) => {
        if (confirm && !window.confirm(confirm)) event.preventDefault();
      }}
    >
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
      <Button type="submit" variant={variant} disabled={pending}>
        {pending ? (pendingLabel ?? "Working…") : label}
      </Button>
      {!state.ok && state.message && (
        <p role="alert" className="text-sm text-destructive">
          {state.message}
        </p>
      )}
    </form>
  );
}
