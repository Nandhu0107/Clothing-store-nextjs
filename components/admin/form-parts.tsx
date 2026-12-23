"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { slugify } from "@/lib/slug";
import { cn } from "@/lib/utils";

export function FieldError({ id, errors }: { id: string; errors?: string[] }) {
  if (!errors?.length) return null;
  return (
    <p id={id} className="text-sm text-destructive">
      {errors[0]}
    </p>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  errors,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  errors?: string[];
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && !errors?.length && <p className="text-xs text-muted-foreground">{hint}</p>}
      <FieldError id={`${htmlFor}-error`} errors={errors} />
    </div>
  );
}

/** Name + URL slug inputs; the slug follows the name until edited by hand. */
export function NameAndSlugFields({
  defaultName = "",
  defaultSlug = "",
  urlPrefix,
  errors,
}: {
  defaultName?: string;
  defaultSlug?: string;
  urlPrefix: string;
  errors?: Record<string, string[] | undefined>;
}) {
  const [name, setName] = useState(defaultName);
  const [slug, setSlug] = useState(defaultSlug);
  const [slugEdited, setSlugEdited] = useState(Boolean(defaultSlug));

  return (
    <>
      <Field label="Name" htmlFor="name" errors={errors?.name}>
        <Input
          id="name"
          name="name"
          value={name}
          required
          maxLength={80}
          aria-invalid={Boolean(errors?.name)}
          onChange={(e) => {
            setName(e.target.value);
            if (!slugEdited) setSlug(slugify(e.target.value));
          }}
        />
      </Field>
      <Field
        label="URL"
        htmlFor="slug"
        hint={`${urlPrefix}${slug || "…"}`}
        errors={errors?.slug}
      >
        <Input
          id="slug"
          name="slug"
          value={slug}
          required
          maxLength={120}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          aria-invalid={Boolean(errors?.slug)}
          onChange={(e) => {
            setSlugEdited(true);
            setSlug(e.target.value.toLowerCase());
          }}
        />
      </Field>
    </>
  );
}

export function FormMessage({ ok, message }: { ok: boolean; message?: string }) {
  if (!message) return null;
  return (
    <p
      role={ok ? "status" : "alert"}
      className={cn("text-sm", ok ? "text-emerald-700 dark:text-emerald-400" : "text-destructive")}
    >
      {message}
    </p>
  );
}
