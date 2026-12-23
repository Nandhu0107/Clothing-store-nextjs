"use client";

import { useState } from "react";
import { PlusIcon, Trash2Icon, WandSparklesIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SIZE_PRESETS, sortSizes } from "@/lib/catalog/sizes";
import {
  buildVariantMatrix,
  type ColorOption,
  type VariantDefaults,
  type VariantRow,
} from "@/lib/catalog/variants";
import { formatINR } from "@/lib/money";
import { NumberInput } from "./number-input";

const comboKey = (color: string, size: string) =>
  `${color.trim().toLowerCase()}|${size.trim().toLowerCase()}`;

function initialColors(variants: VariantRow[]): ColorOption[] {
  const map = new Map<string, string>();
  for (const v of variants) if (!map.has(v.color)) map.set(v.color, v.colorHex ?? "#cccccc");
  const list = [...map].map(([name, hex]) => ({ name, hex }));
  return list.length ? list : [{ name: "", hex: "#222222" }];
}

function initialDefaults(variants: VariantRow[]): VariantDefaults {
  const first = variants[0];
  return first
    ? { pricePaise: first.pricePaise, mrpPaise: first.mrpPaise, stock: 0, weightGrams: first.weightGrams }
    : { pricePaise: 0, mrpPaise: 0, stock: 0, weightGrams: 300 };
}

export function VariantSection({
  productName,
  variants,
  onChange,
}: {
  productName: string;
  variants: VariantRow[];
  onChange: (rows: VariantRow[]) => void;
}) {
  const [sizesText, setSizesText] = useState(() =>
    sortSizes([...new Set(variants.map((v) => v.size))]).join(", "),
  );
  const [colors, setColors] = useState<ColorOption[]>(() => initialColors(variants));
  const [defaults, setDefaults] = useState<VariantDefaults>(() => initialDefaults(variants));
  const [problem, setProblem] = useState<string | null>(null);

  const totalStock = variants.reduce((sum, v) => sum + (v.isActive ? v.stock : 0), 0);

  function generate() {
    const sizes = sizesText.split(",").map((s) => s.trim()).filter(Boolean);
    const namedColors = colors.filter((c) => c.name.trim());
    if (!productName.trim()) return setProblem("Enter the product name first (it starts each SKU).");
    if (sizes.length === 0) return setProblem("Add at least one size.");
    if (namedColors.length === 0) return setProblem("Add at least one colour.");
    if (defaults.pricePaise < 100) return setProblem("Enter the selling price for new variants.");
    if (defaults.mrpPaise < defaults.pricePaise) {
      return setProblem("MRP can't be lower than the selling price.");
    }

    const next = buildVariantMatrix({
      productName,
      sizes,
      colors: namedColors,
      defaults,
      existing: variants,
    });
    const kept = new Set(next.map((row) => comboKey(row.color, row.size)));
    const droppedSaved = variants.filter((v) => v.id && !kept.has(comboKey(v.color, v.size)));
    if (
      droppedSaved.length > 0 &&
      !window.confirm(
        `${droppedSaved.length} saved variant(s) aren't in these sizes/colours and will be removed when you save. Continue?`,
      )
    ) {
      return;
    }
    setProblem(null);
    onChange(next);
  }

  function updateRow(index: number, patch: Partial<VariantRow>) {
    onChange(variants.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function applyPricesToAll() {
    if (defaults.pricePaise < 100) return setProblem("Enter a selling price to apply.");
    setProblem(null);
    onChange(
      variants.map((row) => ({
        ...row,
        pricePaise: defaults.pricePaise,
        mrpPaise: Math.max(defaults.mrpPaise, defaults.pricePaise),
      })),
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* ── Generator ── */}
      <div className="grid gap-5 rounded-lg border bg-muted/30 p-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="sizes">Sizes</Label>
          <Input
            id="sizes"
            value={sizesText}
            onChange={(e) => setSizesText(e.target.value)}
            placeholder="S, M, L, XL"
          />
          <div className="flex flex-wrap gap-2">
            {SIZE_PRESETS.map((preset) => (
              <Button
                key={preset.label}
                type="button"
                variant="outline"
                size="xs"
                onClick={() => setSizesText(preset.sizes.join(", "))}
              >
                {preset.label}
              </Button>
            ))}
          </div>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Colours</legend>
          {colors.map((color, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type="color"
                value={color.hex}
                aria-label={`Swatch for ${color.name || `colour ${i + 1}`}`}
                onChange={(e) =>
                  setColors(colors.map((c, j) => (j === i ? { ...c, hex: e.target.value } : c)))
                }
                className="h-9 w-11 cursor-pointer rounded-md border bg-background p-1"
              />
              <Input
                value={color.name}
                placeholder="e.g. Navy"
                aria-label={`Colour ${i + 1} name`}
                maxLength={40}
                onChange={(e) =>
                  setColors(colors.map((c, j) => (j === i ? { ...c, name: e.target.value } : c)))
                }
                className="max-w-56"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove ${color.name || `colour ${i + 1}`}`}
                disabled={colors.length === 1}
                onClick={() => setColors(colors.filter((_, j) => j !== i))}
              >
                <XIcon />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={() => setColors([...colors, { name: "", hex: "#888888" }])}
          >
            <PlusIcon />
            Add colour
          </Button>
        </fieldset>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="default-price">Price (₹)</Label>
            <NumberInput
              id="default-price"
              rupees
              value={defaults.pricePaise}
              onValueChange={(pricePaise) => setDefaults({ ...defaults, pricePaise })}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="default-mrp">MRP (₹)</Label>
            <NumberInput
              id="default-mrp"
              rupees
              value={defaults.mrpPaise}
              onValueChange={(mrpPaise) => setDefaults({ ...defaults, mrpPaise })}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="default-stock">Opening stock</Label>
            <NumberInput
              id="default-stock"
              value={defaults.stock}
              onValueChange={(stock) => setDefaults({ ...defaults, stock })}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="default-weight">Weight (g)</Label>
            <NumberInput
              id="default-weight"
              value={defaults.weightGrams}
              onValueChange={(weightGrams) => setDefaults({ ...defaults, weightGrams })}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" onClick={generate}>
            <WandSparklesIcon />
            {variants.length ? "Update variants" : "Create variants"}
          </Button>
          {variants.length > 0 && (
            <Button type="button" variant="outline" onClick={applyPricesToAll}>
              Apply price &amp; MRP to all
            </Button>
          )}
          <p className="text-xs text-muted-foreground">
            New sizes/colours get these values. Existing rows keep their price and stock.
          </p>
        </div>
        {problem && (
          <p role="alert" className="text-sm text-destructive">
            {problem}
          </p>
        )}
      </div>

      {/* ── Rows ── */}
      {variants.length > 0 && (
        <div>
          <p className="mb-2 text-sm text-muted-foreground">
            {variants.length} variant(s) · {totalStock} unit(s) in stock · from{" "}
            {formatINR(Math.min(...variants.map((v) => v.pricePaise)))}
          </p>
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full min-w-[46rem] text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">Variant</th>
                  <th scope="col" className="px-3 py-2 font-medium">SKU</th>
                  <th scope="col" className="w-28 px-3 py-2 font-medium">Price ₹</th>
                  <th scope="col" className="w-28 px-3 py-2 font-medium">MRP ₹</th>
                  <th scope="col" className="w-24 px-3 py-2 font-medium">Stock</th>
                  <th scope="col" className="w-24 px-3 py-2 font-medium">Weight g</th>
                  <th scope="col" className="px-3 py-2 font-medium">Active</th>
                  <th scope="col" className="px-3 py-2"><span className="sr-only">Remove</span></th>
                </tr>
              </thead>
              <tbody>
                {variants.map((row, i) => {
                  const label = `${row.color} / ${row.size}`;
                  return (
                    <tr key={row.id ?? comboKey(row.color, row.size)} className="border-t">
                      <th scope="row" className="px-3 py-2 text-left font-normal whitespace-nowrap">
                        <span className="flex items-center gap-2">
                          <span
                            aria-hidden
                            className="size-4 rounded-full border"
                            style={{ backgroundColor: row.colorHex ?? undefined }}
                          />
                          {label}
                        </span>
                      </th>
                      <td className="px-3 py-2">
                        <Input
                          value={row.sku}
                          aria-label={`${label} SKU`}
                          maxLength={64}
                          onChange={(e) => updateRow(i, { sku: e.target.value.toUpperCase() })}
                          className="h-8 min-w-36 font-mono text-xs"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <NumberInput
                          rupees
                          value={row.pricePaise}
                          aria-label={`${label} price in rupees`}
                          onValueChange={(pricePaise) => updateRow(i, { pricePaise })}
                          className="h-8"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <NumberInput
                          rupees
                          value={row.mrpPaise}
                          aria-label={`${label} MRP in rupees`}
                          onValueChange={(mrpPaise) => updateRow(i, { mrpPaise })}
                          className="h-8"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <NumberInput
                          value={row.stock}
                          aria-label={`${label} stock`}
                          onValueChange={(stock) => updateRow(i, { stock })}
                          className="h-8"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <NumberInput
                          value={row.weightGrams}
                          aria-label={`${label} weight in grams`}
                          onValueChange={(weightGrams) => updateRow(i, { weightGrams })}
                          className="h-8"
                        />
                      </td>
                      <td className="px-3 py-2 text-center">
                        <Checkbox
                          checked={row.isActive}
                          aria-label={`${label} on sale`}
                          onCheckedChange={(checked) => updateRow(i, { isActive: checked === true })}
                        />
                      </td>
                      <td className="px-1 py-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${label}`}
                          onClick={() => onChange(variants.filter((_, j) => j !== i))}
                        >
                          <Trash2Icon />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Stock changes are recorded as adjustments. Variants that already have orders are
            hidden instead of deleted when removed.
          </p>
        </div>
      )}
    </div>
  );
}
