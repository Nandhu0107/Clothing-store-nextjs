"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { ArrowLeftIcon, ArrowRightIcon, ImagePlusIcon, Loader2Icon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type EditorImage = {
  id?: string;
  url: string;
  alt: string;
  /** null = shown for every colour. */
  color: string | null;
  width: number | null;
  height: number | null;
};

const MAX_IMAGES = 40;

export function ImageSection({
  images,
  setImages,
  colorNames,
  productName,
}: {
  images: EditorImage[];
  setImages: React.Dispatch<React.SetStateAction<EditorImage[]>>;
  colorNames: string[];
  productName: string;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);

  async function upload(files: File[]) {
    const room = MAX_IMAGES - images.length;
    if (files.length > room) {
      toast.error(`You can add ${room} more image(s) (limit ${MAX_IMAGES}).`);
      files = files.slice(0, Math.max(room, 0));
    }
    setUploading((n) => n + files.length);
    // One at a time keeps memory use on the server low for large photos.
    for (const file of files) {
      try {
        const body = new FormData();
        body.append("file", file);
        const response = await fetch("/api/admin/uploads", { method: "POST", body });
        const data = (await response.json().catch(() => ({}))) as {
          url?: string;
          width?: number;
          height?: number;
          error?: string;
        };
        if (!response.ok || !data.url) {
          toast.error(`${file.name}: ${data.error ?? "upload failed"}`);
          continue;
        }
        const { url, width = null, height = null } = data;
        setImages((current) => [...current, { url, alt: "", color: null, width, height }]);
      } catch {
        toast.error(`${file.name}: upload failed. Check your connection.`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  }

  function update(index: number, patch: Partial<EditorImage>) {
    setImages((current) => current.map((img, i) => (i === index ? { ...img, ...patch } : img)));
  }

  function move(index: number, by: -1 | 1) {
    setImages((current) => {
      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(index + by, 0, item!);
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={uploading > 0 || images.length >= MAX_IMAGES}
          onClick={() => fileInput.current?.click()}
        >
          {uploading > 0 ? <Loader2Icon className="animate-spin" /> : <ImagePlusIcon />}
          {uploading > 0 ? `Uploading ${uploading}…` : "Add photos"}
        </Button>
        <p className="text-xs text-muted-foreground">
          JPEG, PNG, WebP or HEIC, up to 15 MB. Portrait 3:4 looks best. The first photo is the
          main one.
        </p>
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif"
          multiple
          hidden
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = "";
            if (files.length) void upload(files);
          }}
        />
      </div>

      {images.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          No photos yet. Products without photos show a plain colour block.
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
          {images.map((image, i) => (
            <li key={image.url} className="flex flex-col gap-2 rounded-lg border bg-card p-2">
              <div className="relative aspect-[3/4] overflow-hidden rounded-md bg-muted">
                <Image
                  src={image.url}
                  alt={image.alt || `${productName} photo ${i + 1}`}
                  fill
                  sizes="200px"
                  className="object-cover"
                />
                {i === 0 && (
                  <span className="absolute top-2 left-2 rounded bg-foreground px-1.5 py-0.5 text-[10px] font-medium text-background uppercase">
                    Main
                  </span>
                )}
              </div>
              <select
                value={image.color ?? ""}
                aria-label={`Photo ${i + 1} colour`}
                onChange={(e) => update(i, { color: e.target.value || null })}
                className="h-8 rounded-md border bg-background px-2 text-sm"
              >
                <option value="">All colours</option>
                {colorNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
                {image.color && !colorNames.includes(image.color) && (
                  <option value={image.color}>{image.color} (no variants)</option>
                )}
              </select>
              <Input
                value={image.alt}
                placeholder="Describe the photo"
                aria-label={`Photo ${i + 1} description (alt text)`}
                maxLength={200}
                onChange={(e) => update(i, { alt: e.target.value })}
                className="h-8 text-sm"
              />
              <div className="flex justify-between">
                <div className="flex">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Move photo ${i + 1} earlier`}
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                  >
                    <ArrowLeftIcon />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Move photo ${i + 1} later`}
                    disabled={i === images.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowRightIcon />
                  </Button>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove photo ${i + 1}`}
                  onClick={() => setImages((current) => current.filter((_, j) => j !== i))}
                >
                  <Trash2Icon />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
