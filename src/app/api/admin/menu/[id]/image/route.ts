import { getEnv } from "@/db/client";
import { setItemImage } from "@/db/menu";
import { IMAGE_TYPES, MAX_IMAGE_BYTES, mediaUrl, sniffImageType } from "@/lib/media";
import { adminHandler, type IdParams } from "@/lib/server/admin";
import { fail, json, parseId } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/**
 * Upload / replace a menu item photo (multipart/form-data, field "file").
 * JPEG, PNG or WebP up to 5 MB; the type is checked from the file's bytes, not its name.
 * Stored in R2 as menu/<uuid>.<ext>; the key is saved on the item and the old object deleted.
 */
export const POST = adminHandler(async (req: Request, ctx: IdParams) => {
  const id = parseId((await ctx.params).id);
  if (!id) return fail(404, "Menu item not found.");

  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_IMAGE_BYTES + 64 * 1024) return fail(413, "Image must be 5 MB or smaller.");

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail(400, "Expected a multipart form upload.");
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return fail(400, "Choose an image to upload.");
  if (file.size > MAX_IMAGE_BYTES) return fail(413, "Image must be 5 MB or smaller.");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniffImageType(bytes);
  if (!mime) return fail(415, "Only JPEG, PNG or WebP images are allowed.");

  const env = await getEnv();
  const key = `menu/${crypto.randomUUID()}.${IMAGE_TYPES[mime]}`;
  await env.MEDIA_BUCKET.put(key, bytes, {
    httpMetadata: { contentType: mime, cacheControl: "public, max-age=31536000, immutable" },
    customMetadata: { menuItemId: String(id), originalName: file.name.slice(0, 120) },
  });

  let previous: string | null;
  try {
    previous = await setItemImage(env.DB, id, key);
  } catch (err) {
    await env.MEDIA_BUCKET.delete(key); // don't leave an orphan if the item vanished
    throw err;
  }
  if (previous && previous !== key) await env.MEDIA_BUCKET.delete(previous);

  return json({ imageKey: key, imageUrl: mediaUrl(key, env.MEDIA_BASE_URL) }, 201);
});

export const DELETE = adminHandler(async (_req: Request, ctx: IdParams) => {
  const id = parseId((await ctx.params).id);
  if (!id) return fail(404, "Menu item not found.");
  const env = await getEnv();
  const previous = await setItemImage(env.DB, id, null);
  if (previous) await env.MEDIA_BUCKET.delete(previous);
  return json({ ok: true });
});
