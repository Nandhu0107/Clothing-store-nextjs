import { readStoredFile } from "@/lib/storage";

const CONTENT_TYPES: Record<string, string> = {
  webp: "image/webp",
  jpg: "image/jpeg",
  png: "image/png",
};

// Serves uploaded images from local storage. File names are random and never
// reused, so responses can be cached forever.
export async function GET(
  _request: Request,
  { params }: RouteContext<"/media/[...path]">,
) {
  const { path } = await params;
  const key = path.join("/");
  const file = await readStoredFile(key);
  if (!file) {
    return new Response("Not found", { status: 404 });
  }
  const ext = key.slice(key.lastIndexOf(".") + 1);
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": CONTENT_TYPES[ext] ?? "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
