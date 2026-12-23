"use client";

import Image from "next/image";
import { useActionState, useState } from "react";
import { Field, FormMessage } from "@/components/admin/form-parts";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { initialFormState } from "@/lib/action-result";
import { saveBannerAction } from "@/server/actions/admin/banners";

export type BannerFormValues = {
  id?: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  linkUrl: string;
  position: string;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
};

export function BannerForm({ banner }: { banner?: BannerFormValues }) {
  const [state, action, pending] = useActionState(saveBannerAction, initialFormState);
  const [imageUrl, setImageUrl] = useState(banner?.imageUrl ?? "");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const errors = state.fieldErrors;

  async function upload(file: File) {
    setUploading(true);
    setUploadError(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch("/api/admin/uploads", { method: "POST", body });
      const data = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!response.ok || !data.url) setUploadError(data.error ?? "Upload failed");
      else setImageUrl(data.url);
    } catch {
      setUploadError("Upload failed. Check your connection.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <form action={action} className="grid max-w-2xl gap-5 sm:grid-cols-2">
      {banner?.id && <input type="hidden" name="id" value={banner.id} />}
      <input type="hidden" name="imageUrl" value={imageUrl} />
      <div className="flex flex-col gap-2 sm:col-span-2">
        <Label htmlFor="banner-image">Image (wide, e.g. 1920 × 800)</Label>
        {imageUrl && (
          <div className="relative aspect-[12/5] overflow-hidden rounded-md border bg-muted">
            <Image src={imageUrl} alt="" fill sizes="640px" className="object-cover" />
          </div>
        )}
        <Input
          id="banner-image"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          disabled={uploading}
        />
        {uploading && <p className="text-sm text-muted-foreground">Uploading…</p>}
        {(uploadError || errors?.imageUrl) && (
          <p className="text-sm text-destructive">{uploadError ?? errors?.imageUrl?.[0]}</p>
        )}
      </div>
      <Field label="Headline (optional)" htmlFor="title" errors={errors?.title}>
        <Input id="title" name="title" defaultValue={banner?.title} maxLength={80} />
      </Field>
      <Field label="Line under it (optional)" htmlFor="subtitle" errors={errors?.subtitle}>
        <Input id="subtitle" name="subtitle" defaultValue={banner?.subtitle} maxLength={160} />
      </Field>
      <Field label="Link (optional)" htmlFor="linkUrl" errors={errors?.linkUrl} hint="e.g. /c/men or /collections/summer">
        <Input id="linkUrl" name="linkUrl" defaultValue={banner?.linkUrl} />
      </Field>
      <Field label="Order" htmlFor="position" errors={errors?.position} hint="Lowest shows first, as the main banner">
        <Input id="position" name="position" inputMode="numeric" defaultValue={banner?.position ?? "0"} />
      </Field>
      <Field label="Starts (India time, optional)" htmlFor="startsAt" errors={errors?.startsAt}>
        <Input id="startsAt" name="startsAt" type="datetime-local" defaultValue={banner?.startsAt} />
      </Field>
      <Field label="Ends (India time, optional)" htmlFor="endsAt" errors={errors?.endsAt}>
        <Input id="endsAt" name="endsAt" type="datetime-local" defaultValue={banner?.endsAt} />
      </Field>
      <div className="flex items-center gap-2 sm:col-span-2">
        <Checkbox id="isActive" name="isActive" defaultChecked={banner?.isActive ?? true} />
        <Label htmlFor="isActive">Show on the home page</Label>
      </div>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <Button type="submit" disabled={pending || uploading}>
          {pending ? "Saving…" : banner?.id ? "Save changes" : "Create banner"}
        </Button>
        <FormMessage ok={state.ok} message={state.message} />
      </div>
    </form>
  );
}
