"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { initialFormState, type FormState } from "@/lib/action-result";
import { saveCategory, saveCollection, saveSizeChart } from "@/server/actions/admin/catalog";
import { Field, FormMessage, NameAndSlugFields } from "./form-parts";

function ActiveCheckbox({ defaultChecked }: { defaultChecked: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <Checkbox id="isActive" name="isActive" defaultChecked={defaultChecked} />
      <Label htmlFor="isActive" className="font-normal">
        Show in the store
      </Label>
    </div>
  );
}

function PositionField({ defaultValue, errors }: { defaultValue: number; errors?: string[] }) {
  return (
    <Field label="Display order" htmlFor="position" hint="Lower numbers appear first." errors={errors}>
      <Input
        id="position"
        name="position"
        type="number"
        min={0}
        max={9999}
        defaultValue={defaultValue}
        className="w-32"
      />
    </Field>
  );
}

function Footer({ state, pending, isNew }: { state: FormState; pending: boolean; isNew: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : isNew ? "Create" : "Save changes"}
      </Button>
      <FormMessage ok={state.ok} message={state.message} />
    </div>
  );
}

// ── Category ───────────────────────────────────────────────────────────────

export type CategoryFormValues = {
  id?: string;
  name: string;
  slug: string;
  parentId: string | null;
  description: string | null;
  position: number;
  isActive: boolean;
};

export function CategoryForm({
  category,
  parents,
}: {
  category?: CategoryFormValues;
  /** Top-level categories that can be chosen as parent. */
  parents: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(saveCategory, initialFormState);
  const errors = state.fieldErrors;

  return (
    <form action={action} className="flex max-w-xl flex-col gap-5">
      {category?.id && <input type="hidden" name="id" value={category.id} />}
      <NameAndSlugFields
        defaultName={category?.name}
        defaultSlug={category?.slug}
        urlPrefix="/c/"
        errors={errors}
      />
      <Field label="Parent category" htmlFor="parentId" errors={errors?.parentId}>
        <select
          id="parentId"
          name="parentId"
          defaultValue={category?.parentId ?? ""}
          className="h-9 rounded-md border bg-background px-3 text-sm"
        >
          <option value="">None (top level)</option>
          {parents
            .filter((p) => p.id !== category?.id)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </select>
      </Field>
      <Field label="Description" htmlFor="description" hint="Shown at the top of the category page." errors={errors?.description}>
        <Textarea
          id="description"
          name="description"
          rows={3}
          maxLength={1000}
          defaultValue={category?.description ?? ""}
        />
      </Field>
      <PositionField defaultValue={category?.position ?? 0} errors={errors?.position} />
      <ActiveCheckbox defaultChecked={category?.isActive ?? true} />
      <Footer state={state} pending={pending} isNew={!category?.id} />
    </form>
  );
}

// ── Collection ─────────────────────────────────────────────────────────────

export type CollectionFormValues = {
  id?: string;
  name: string;
  slug: string;
  description: string | null;
  position: number;
  isActive: boolean;
};

export function CollectionForm({ collection }: { collection?: CollectionFormValues }) {
  const [state, action, pending] = useActionState(saveCollection, initialFormState);
  const errors = state.fieldErrors;

  return (
    <form action={action} className="flex max-w-xl flex-col gap-5">
      {collection?.id && <input type="hidden" name="id" value={collection.id} />}
      <NameAndSlugFields
        defaultName={collection?.name}
        defaultSlug={collection?.slug}
        urlPrefix="/collections/"
        errors={errors}
      />
      <Field label="Description" htmlFor="description" errors={errors?.description}>
        <Textarea
          id="description"
          name="description"
          rows={3}
          maxLength={1000}
          defaultValue={collection?.description ?? ""}
        />
      </Field>
      <PositionField defaultValue={collection?.position ?? 0} errors={errors?.position} />
      <ActiveCheckbox defaultChecked={collection?.isActive ?? true} />
      <p className="text-sm text-muted-foreground">
        Add products to this collection from each product’s editor.
      </p>
      <Footer state={state} pending={pending} isNew={!collection?.id} />
    </form>
  );
}

// ── Size chart ─────────────────────────────────────────────────────────────

export type SizeChartFormValues = {
  id?: string;
  name: string;
  columns: string[];
  rows: string[][];
};

export function SizeChartForm({ chart }: { chart?: SizeChartFormValues }) {
  const [state, action, pending] = useActionState(saveSizeChart, initialFormState);
  const errors = state.fieldErrors;

  return (
    <form action={action} className="flex max-w-2xl flex-col gap-5">
      {chart?.id && <input type="hidden" name="id" value={chart.id} />}
      <Field label="Name" htmlFor="name" hint="For your reference, e.g. “Men’s tops”." errors={errors?.name}>
        <Input id="name" name="name" required maxLength={80} defaultValue={chart?.name} />
      </Field>
      <Field
        label="Columns"
        htmlFor="columns"
        hint="Separate with commas, e.g. Size, Chest (in), Length (in)"
        errors={errors?.columns}
      >
        <Input
          id="columns"
          name="columns"
          required
          defaultValue={chart?.columns.join(", ") ?? "Size, Chest (in), Length (in)"}
        />
      </Field>
      <Field
        label="Rows"
        htmlFor="rows"
        hint="One size per line, values separated by commas, e.g. M, 40, 28"
        errors={errors?.rows}
      >
        <Textarea
          id="rows"
          name="rows"
          required
          rows={8}
          className="font-mono text-sm"
          defaultValue={chart?.rows.map((r) => r.join(", ")).join("\n") ?? ""}
        />
      </Field>
      <Footer state={state} pending={pending} isNew={!chart?.id} />
    </form>
  );
}
