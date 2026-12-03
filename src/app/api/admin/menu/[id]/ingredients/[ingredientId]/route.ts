import { getDb } from "@/db/client";
import { setItemIngredientOutOfOrder } from "@/db/menu";
import { adminHandler } from "@/lib/server/admin";
import { fail, json, parseBody, parseId } from "@/lib/server/http";
import { outOfOrderSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Mark one ingredient Out of Order on one specific menu item (e.g. Cheese on Cheesy Russian Kota). */
export const PATCH = adminHandler(async (req: Request, ctx: { params: Promise<{ id: string; ingredientId: string }> }) => {
  const p = await ctx.params;
  const itemId = parseId(p.id);
  const ingredientId = parseId(p.ingredientId);
  if (!itemId || !ingredientId) return fail(404, "Not found.");
  const parsed = await parseBody(req, outOfOrderSchema);
  if (!parsed.ok) return parsed.response;
  const changed = await setItemIngredientOutOfOrder(await getDb(), itemId, ingredientId, parsed.data.isOutOfOrder);
  if (!changed) return fail(404, "That ingredient isn't on this item.");
  return json({ ok: true });
});
