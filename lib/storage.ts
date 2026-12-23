import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

// File storage for uploaded images.
//
// Development uses the local disk (UPLOAD_DIR, default ./uploads), served by
// app/media/[...path]/route.ts. Before launch, swap this module for
// Cloudinary or S3-compatible storage (e.g. Cloudflare R2): keep the same
// `saveFile` / `readStoredFile` signatures and return https URLs.

// turbopackIgnore: the folder is only known at runtime; without the hint the
// build would trace (and ship) the whole project.
const UPLOAD_DIR = path.resolve(/* turbopackIgnore: true */ process.env.UPLOAD_DIR || "uploads");
const KEY_PATTERN = /^[a-z0-9-]+(\/[a-z0-9-]+)*\.(webp|jpg|png)$/;

export const PUBLIC_PREFIX = "/media/";

function resolveKey(key: string): string {
  if (!KEY_PATTERN.test(key)) throw new Error("Invalid storage key");
  const full = path.resolve(UPLOAD_DIR, key);
  // Defence in depth against path traversal.
  if (!full.startsWith(UPLOAD_DIR + path.sep)) throw new Error("Invalid storage key");
  return full;
}

/** Saves bytes under `key` (e.g. "products/3f2a….webp") and returns its public URL. */
export async function saveFile(key: string, data: Uint8Array): Promise<string> {
  const full = resolveKey(key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, data, { flag: "wx" }); // never overwrite
  return PUBLIC_PREFIX + key;
}

/** Reads a stored file, or returns null if the key is invalid or missing. */
export async function readStoredFile(key: string): Promise<Buffer | null> {
  try {
    return await readFile(/* turbopackIgnore: true */ resolveKey(key));
  } catch {
    return null;
  }
}
