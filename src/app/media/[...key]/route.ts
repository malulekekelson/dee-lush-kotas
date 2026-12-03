import { getEnv } from "@/db/client";
import { MEDIA_KEY_PATTERN } from "@/lib/media";

export const dynamic = "force-dynamic";

/**
 * Serves menu photos from R2: GET /media/menu/<uuid>.<ext>
 * Keys are immutable (a new upload always gets a new key), so responses are cached for a year.
 */
export async function GET(req: Request, ctx: { params: Promise<{ key: string[] }> }): Promise<Response> {
  const key = (await ctx.params).key.join("/");
  if (!MEDIA_KEY_PATTERN.test(key)) return new Response("Not found", { status: 404 });

  const env = await getEnv();
  const object = await env.MEDIA_BUCKET.get(key, { onlyIf: req.headers });
  if (!object) return new Response("Not found", { status: 404 });

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  headers.set("X-Content-Type-Options", "nosniff");

  // Conditional request matched (If-None-Match etc.): R2 returns metadata without a body.
  if (!("body" in object)) return new Response(null, { status: 304, headers });
  return new Response(object.body, { status: 200, headers });
}
