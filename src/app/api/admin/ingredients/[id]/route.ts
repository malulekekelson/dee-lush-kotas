import { getDb } from "@/db/client";
import { setIngredientAvailability } from "@/db/menu";
import { adminHandler, type IdParams } from "@/lib/server/admin";
import { fail, json, parseBody, parseId } from "@/lib/server/http";
import { availabilitySchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Global toggle: mark an ingredient Out of Order across the whole menu. */
export const PATCH = adminHandler(async (req: Request, ctx: IdParams) => {
  const id = parseId((await ctx.params).id);
  if (!id) return fail(404, "Ingredient not found.");
  const parsed = await parseBody(req, availabilitySchema);
  if (!parsed.ok) return parsed.response;
  const changed = await setIngredientAvailability(await getDb(), id, parsed.data.isAvailable);
  if (!changed) return fail(404, "Ingredient not found.");
  return json({ ok: true });
});
