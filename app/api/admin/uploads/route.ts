import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { getCurrentUser } from "@/lib/session";
import { saveFile } from "@/lib/storage";

const MAX_BYTES = 15 * 1024 * 1024; // 15 MB
const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp", "avif", "heif", "tiff"]);
const MAX_DIMENSION = 2400;

function json(body: unknown, status = 200) {
  return Response.json(body, { status });
}

/** Same check Next.js applies to Server Actions: Origin host must match. */
function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false; // e.g. "Origin: null"
  }
}

/**
 * Admin image upload. Accepts one image as multipart field "file", re-encodes
 * it to WebP (auto-rotated, at most 2400px, photo metadata such as GPS
 * stripped) and returns { url, width, height }.
 */
export async function POST(request: Request) {
  // Extra CSRF protection on top of SameSite cookies.
  if (!isSameOrigin(request)) {
    return json({ error: "Cross-site upload refused" }, 403);
  }

  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return json({ error: "Not allowed" }, 403);
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_BYTES + 64 * 1024) {
    return json({ error: "Image is larger than 15 MB" }, 413);
  }

  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return json({ error: "Expected a multipart form upload" }, 400);
  }
  if (!(file instanceof File)) {
    return json({ error: "No file uploaded" }, 400);
  }
  if (file.size > MAX_BYTES) {
    return json({ error: "Image is larger than 15 MB" }, 413);
  }

  const result = await toWebp(Buffer.from(await file.arrayBuffer()));
  if ("error" in result) return json({ error: result.error }, 415);

  const url = await saveFile(`products/${randomUUID()}.webp`, result.data);
  return json({ url, width: result.width, height: result.height }, 201);
}

async function toWebp(
  input: Buffer,
): Promise<{ data: Buffer; width: number; height: number } | { error: string }> {
  try {
    // Checks the real file contents, not the file name or browser-sent type.
    const meta = await sharp(input).metadata();
    if (!meta.format || !ALLOWED_FORMATS.has(meta.format)) {
      return { error: "Upload a JPEG, PNG, WebP, AVIF or HEIC image" };
    }
    const { data, info } = await sharp(input, { limitInputPixels: 100_000_000 })
      .rotate() // apply the camera's orientation, then drop the metadata
      .resize({
        width: MAX_DIMENSION,
        height: MAX_DIMENSION,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 85 })
      .toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height };
  } catch {
    return { error: "That file isn't a readable image" };
  }
}
