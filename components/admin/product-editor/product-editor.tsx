"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { ExternalLinkIcon, Loader2Icon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { VariantRow } from "@/lib/catalog/variants";
import { slugify } from "@/lib/slug";
import { deleteProduct, saveProduct } from "@/server/actions/admin/products";
import type { ProductEditorOptions } from "@/server/admin/catalog";
import { ImageSection, type EditorImage } from "./image-section";
import { VariantSection } from "./variant-section";

type Status = "DRAFT" | "ACTIVE" | "ARCHIVED";
type Gender = "MEN" | "WOMEN" | "UNISEX" | "KIDS";

export type ProductEditorInitial = {
  id: string;
  name: string;
  slug: string;
  description: string;
  brand: string | null;
  material: string | null;
  careInstructions: string | null;
  fit: string | null;
  gender: Gender | null;
  status: Status;
  hsnCode: string | null;
  gstRateBps: number;
  isFeatured: boolean;
  categoryId: string | null;
  sizeChartId: string | null;
  collectionIds: string[];
  variants: VariantRow[];
  images: EditorImage[];
  hasOrders: boolean;
};

type Fields = {
  name: string;
  slug: string;
  description: string;
  brand: string;
  material: string;
  careInstructions: string;
  fit: string;
  gender: Gender | "";
  status: Status;
  hsnCode: string;
  gstPercent: string;
  isFeatured: boolean;
  categoryId: string;
  sizeChartId: string;
  collectionIds: string[];
};

function initialFields(p?: ProductEditorInitial): Fields {
  return {
    name: p?.name ?? "",
    slug: p?.slug ?? "",
    description: p?.description ?? "",
    brand: p?.brand ?? "",
    material: p?.material ?? "",
    careInstructions: p?.careInstructions ?? "",
    fit: p?.fit ?? "",
    gender: p?.gender ?? "",
    status: p?.status ?? "DRAFT",
    hsnCode: p?.hsnCode ?? "",
    gstPercent: String((p?.gstRateBps ?? 500) / 100),
    isFeatured: p?.isFeatured ?? false,
    categoryId: p?.categoryId ?? "",
    sizeChartId: p?.sizeChartId ?? "",
    collectionIds: p?.collectionIds ?? [],
  };
}

/** The shape saveProduct() validates. */
function toPayload(
  id: string | undefined,
  f: Fields,
  variants: VariantRow[],
  images: EditorImage[],
) {
  const gst = Number(f.gstPercent);
  return {
    id,
    name: f.name,
    slug: f.slug,
    description: f.description,
    brand: f.brand,
    material: f.material,
    careInstructions: f.careInstructions,
    fit: f.fit,
    gender: f.gender || null,
    status: f.status,
    hsnCode: f.hsnCode,
    gstRateBps: f.gstPercent.trim() === "" || !Number.isFinite(gst) ? NaN : Math.round(gst * 100),
    isFeatured: f.isFeatured,
    categoryId: f.categoryId,
    sizeChartId: f.sizeChartId,
    collectionIds: f.collectionIds,
    variants,
    images,
  };
}

const STATUS_HELP: Record<Status, string> = {
  DRAFT: "Hidden from the store while you work on it.",
  ACTIVE: "Visible and searchable in the store.",
  ARCHIVED: "Hidden; kept for order history.",
};

const selectClass = "h-9 w-full rounded-md border bg-background px-3 text-sm";

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
      <div>
        <h2 className="font-semibold">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}

export function ProductEditor({
  product,
  options,
}: {
  product?: ProductEditorInitial;
  options: ProductEditorOptions;
}) {
  const router = useRouter();
  const [fields, setFields] = useState<Fields>(() => initialFields(product));
  const [slugEdited, setSlugEdited] = useState(Boolean(product));
  const [variants, setVariants] = useState<VariantRow[]>(product?.variants ?? []);
  const [images, setImages] = useState<EditorImage[]>(product?.images ?? []);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, startSaving] = useTransition();
  const [deleting, startDeleting] = useTransition();

  const payload = toPayload(product?.id, fields, variants, images);
  const snapshot = JSON.stringify(payload);
  const [savedSnapshot] = useState(snapshot);
  const dirty = snapshot !== savedSnapshot;

  // Warn before leaving the page with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const colorNames = useMemo(() => [...new Set(variants.map((v) => v.color))], [variants]);

  function set<K extends keyof Fields>(key: K, value: Fields[K]) {
    setFields((current) => ({ ...current, [key]: value }));
  }

  function save() {
    if (!Number.isFinite(payload.gstRateBps) || payload.gstRateBps > 10_000) {
      setErrors(["GST rate must be a number from 0 to 100."]);
      return;
    }
    setErrors([]);
    startSaving(async () => {
      const result = await saveProduct(payload);
      if (!result.ok) {
        setErrors(result.errors);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      toast.success("Product saved");
      if (product) {
        // The page reloads the product; the editor restarts from the saved copy.
        router.refresh();
      } else {
        router.replace(`/admin/products/${result.id}`);
      }
    });
  }

  function remove() {
    if (!product) return;
    if (!window.confirm(`Delete “${product.name}”? This can't be undone.`)) return;
    startDeleting(async () => {
      const result = await deleteProduct(product.id);
      if (result && !result.ok) toast.error(result.error);
    });
  }

  const busy = saving || deleting;

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      {/* ── Action bar ── */}
      <div className="sticky top-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur sm:-mx-8 sm:px-8">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {saving ? "Saving…" : dirty ? "Unsaved changes" : product ? "All changes saved" : "New product"}
        </p>
        <div className="flex flex-wrap gap-2">
          {product && product.status === "ACTIVE" && (
            <Button asChild variant="ghost">
              <Link href={`/p/${product.slug}`} target="_blank">
                <ExternalLinkIcon />
                View in store
              </Link>
            </Button>
          )}
          {product && (
            <Button
              type="button"
              variant="outline"
              onClick={remove}
              disabled={busy || product.hasOrders}
              title={product.hasOrders ? "This product has orders. Archive it instead." : undefined}
            >
              {deleting ? <Loader2Icon className="animate-spin" /> : <Trash2Icon />}
              Delete
            </Button>
          )}
          <Button type="submit" disabled={busy || (Boolean(product) && !dirty)}>
            {saving && <Loader2Icon className="animate-spin" />}
            {product ? "Save" : "Create product"}
          </Button>
        </div>
      </div>

      {errors.length > 0 && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-4">
          <p className="font-medium text-destructive">Couldn’t save:</p>
          <ul className="mt-2 list-disc pl-5 text-sm text-destructive">
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[1fr_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Section title="Basics">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2 sm:col-span-2">
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  value={fields.name}
                  required
                  maxLength={150}
                  onChange={(e) => {
                    const name = e.target.value;
                    setFields((f) => ({ ...f, name, slug: slugEdited ? f.slug : slugify(name) }));
                  }}
                />
              </div>
              <div className="flex flex-col gap-2 sm:col-span-2">
                <Label htmlFor="slug">URL</Label>
                <Input
                  id="slug"
                  value={fields.slug}
                  required
                  maxLength={120}
                  onChange={(e) => {
                    setSlugEdited(true);
                    set("slug", e.target.value.toLowerCase());
                  }}
                />
                <p className="text-xs text-muted-foreground">
                  /p/{fields.slug || "…"}
                  {product?.status === "ACTIVE" && " · Changing this breaks old links."}
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:col-span-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  rows={5}
                  maxLength={5000}
                  value={fields.description}
                  onChange={(e) => set("description", e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="brand">Brand</Label>
                <Input
                  id="brand"
                  maxLength={80}
                  value={fields.brand}
                  onChange={(e) => set("brand", e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="fit">Fit</Label>
                <Input
                  id="fit"
                  maxLength={80}
                  placeholder="Regular, Slim, Relaxed…"
                  value={fields.fit}
                  onChange={(e) => set("fit", e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="material">Material</Label>
                <Input
                  id="material"
                  maxLength={200}
                  placeholder="100% cotton"
                  value={fields.material}
                  onChange={(e) => set("material", e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="care">Care</Label>
                <Input
                  id="care"
                  maxLength={500}
                  placeholder="Machine wash cold"
                  value={fields.careInstructions}
                  onChange={(e) => set("careInstructions", e.target.value)}
                />
              </div>
            </div>
          </Section>

          <Section
            title="Sizes, colours and stock"
            description="List the sizes and colours, then create a variant for each combination."
          >
            <VariantSection
              productName={fields.name}
              variants={variants}
              onChange={setVariants}
            />
          </Section>

          <Section
            title="Photos"
            description="Tag a photo with a colour to show it when that colour is chosen."
          >
            <ImageSection
              images={images}
              setImages={setImages}
              colorNames={colorNames}
              productName={fields.name}
            />
          </Section>
        </div>

        <div className="flex flex-col gap-6">
          <Section title="Status">
            <div className="flex flex-col gap-2">
              <Label htmlFor="status" className="sr-only">
                Status
              </Label>
              <select
                id="status"
                value={fields.status}
                onChange={(e) => set("status", e.target.value as Status)}
                className={selectClass}
              >
                <option value="DRAFT">Draft</option>
                <option value="ACTIVE">Active</option>
                <option value="ARCHIVED">Archived</option>
              </select>
              <p className="text-xs text-muted-foreground">{STATUS_HELP[fields.status]}</p>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="featured"
                checked={fields.isFeatured}
                onCheckedChange={(checked) => set("isFeatured", checked === true)}
              />
              <Label htmlFor="featured" className="font-normal">
                Featured
              </Label>
            </div>
          </Section>

          <Section title="Organisation">
            <div className="flex flex-col gap-2">
              <Label htmlFor="category">Category</Label>
              <select
                id="category"
                value={fields.categoryId}
                onChange={(e) => set("categoryId", e.target.value)}
                className={selectClass}
              >
                <option value="">None</option>
                {options.categories.map((parent) =>
                  parent.children.length ? (
                    <optgroup key={parent.id} label={parent.name}>
                      <option value={parent.id}>{parent.name} (all)</option>
                      {parent.children.map((child) => (
                        <option key={child.id} value={child.id}>
                          {child.name}
                        </option>
                      ))}
                    </optgroup>
                  ) : (
                    <option key={parent.id} value={parent.id}>
                      {parent.name}
                    </option>
                  ),
                )}
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="gender">For</Label>
              <select
                id="gender"
                value={fields.gender}
                onChange={(e) => set("gender", e.target.value as Gender | "")}
                className={selectClass}
              >
                <option value="">Not set</option>
                <option value="MEN">Men</option>
                <option value="WOMEN">Women</option>
                <option value="UNISEX">Unisex</option>
                <option value="KIDS">Kids</option>
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="size-chart">Size chart</Label>
              <select
                id="size-chart"
                value={fields.sizeChartId}
                onChange={(e) => set("sizeChartId", e.target.value)}
                className={selectClass}
              >
                <option value="">None</option>
                {options.sizeCharts.map((chart) => (
                  <option key={chart.id} value={chart.id}>
                    {chart.name}
                  </option>
                ))}
              </select>
            </div>
            {options.collections.length > 0 && (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-sm font-medium">Collections</legend>
                {options.collections.map((collection) => {
                  const checked = fields.collectionIds.includes(collection.id);
                  return (
                    <div key={collection.id} className="flex items-center gap-2">
                      <Checkbox
                        id={`collection-${collection.id}`}
                        checked={checked}
                        onCheckedChange={(next) =>
                          set(
                            "collectionIds",
                            next === true
                              ? [...fields.collectionIds, collection.id]
                              : fields.collectionIds.filter((id) => id !== collection.id),
                          )
                        }
                      />
                      <Label htmlFor={`collection-${collection.id}`} className="font-normal">
                        {collection.name}
                      </Label>
                    </div>
                  );
                })}
              </fieldset>
            )}
          </Section>

          <Section title="Tax" description="Used on GST invoices. Ask your CA which rate applies.">
            <div className="flex flex-col gap-2">
              <Label htmlFor="hsn">HSN code</Label>
              <Input
                id="hsn"
                inputMode="numeric"
                maxLength={8}
                placeholder="e.g. 6109"
                value={fields.hsnCode}
                onChange={(e) => set("hsnCode", e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="gst">GST rate (%)</Label>
              <Input
                id="gst"
                inputMode="decimal"
                value={fields.gstPercent}
                onChange={(e) => set("gstPercent", e.target.value.replace(/[^\d.]/g, ""))}
                className="w-28"
              />
              <p className="text-xs text-muted-foreground">
                Prices you enter include GST.
              </p>
            </div>
          </Section>
        </div>
      </div>
    </form>
  );
}
