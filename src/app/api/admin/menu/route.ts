import { getEnv } from "@/db/client";
import { listIngredients, loadMenu, saveMenuItem } from "@/db/menu";
import { adminHandler } from "@/lib/server/admin";
import { json, parseBody } from "@/lib/server/http";
import { menuItemSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Full menu (incl. hidden/unavailable items) + global ingredient list for the admin portal. */
export const GET = adminHandler(async () => {
  const env = await getEnv();
  const [menu, ingredients] = await Promise.all([loadMenu(env.DB, env.MEDIA_BASE_URL), listIngredients(env.DB)]);
  return json({ ...menu, ingredients });
});

/** Create a menu item. The photo is uploaded afterwards via POST /api/admin/menu/:id/image. */
export const POST = adminHandler(async (req: Request) => {
  const parsed = await parseBody(req, menuItemSchema);
  if (!parsed.ok) return parsed.response;
  const env = await getEnv();
  const id = await saveMenuItem(env.DB, parsed.data);
  return json({ id }, 201);
});
