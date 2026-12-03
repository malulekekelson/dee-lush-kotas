import { getEnv } from "@/db/client";
import { deleteMenuItem, saveMenuItem, setItemAvailability } from "@/db/menu";
import { adminHandler, type IdParams } from "@/lib/server/admin";
import { fail, json, parseBody, parseId } from "@/lib/server/http";
import { menuItemPatchSchema, menuItemSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Full edit: name, category, price, description, ingredients, sauces/extras flags. */
export const PUT = adminHandler(async (req: Request, ctx: IdParams) => {
  const id = parseId((await ctx.params).id);
  if (!id) return fail(404, "Menu item not found.");
  const parsed = await parseBody(req, menuItemSchema);
  if (!parsed.ok) return parsed.response;
  await saveMenuItem((await getEnv()).DB, parsed.data, id);
  return json({ id });
});

/** Quick toggle: whole item available / sold out. */
export const PATCH = adminHandler(async (req: Request, ctx: IdParams) => {
  const id = parseId((await ctx.params).id);
  if (!id) return fail(404, "Menu item not found.");
  const parsed = await parseBody(req, menuItemPatchSchema);
  if (!parsed.ok) return parsed.response;
  const changed = await setItemAvailability((await getEnv()).DB, id, parsed.data.isAvailable);
  if (!changed) return fail(404, "Menu item not found.");
  return json({ ok: true });
});

export const DELETE = adminHandler(async (_req: Request, ctx: IdParams) => {
  const id = parseId((await ctx.params).id);
  if (!id) return fail(404, "Menu item not found.");
  const env = await getEnv();
  const imageKey = await deleteMenuItem(env.DB, id);
  if (imageKey) await env.MEDIA_BUCKET.delete(imageKey);
  return json({ ok: true });
});
