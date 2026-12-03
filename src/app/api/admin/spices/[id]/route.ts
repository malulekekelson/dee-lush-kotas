import { getDb } from "@/db/client";
import { deleteSpice, setSpiceAvailability } from "@/db/menu";
import { adminHandler, type IdParams } from "@/lib/server/admin";
import { fail, json, parseBody, parseId } from "@/lib/server/http";
import { availabilitySchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Mark a spice in stock / Out of Order. */
export const PATCH = adminHandler(async (req: Request, ctx: IdParams) => {
  const id = parseId((await ctx.params).id);
  if (!id) return fail(404, "Spice not found.");
  const parsed = await parseBody(req, availabilitySchema);
  if (!parsed.ok) return parsed.response;
  const changed = await setSpiceAvailability(await getDb(), id, parsed.data.isAvailable);
  if (!changed) return fail(404, "Spice not found.");
  return json({ ok: true });
});

export const DELETE = adminHandler(async (_req: Request, ctx: IdParams) => {
  const id = parseId((await ctx.params).id);
  if (!id) return fail(404, "Spice not found.");
  if (!(await deleteSpice(await getDb(), id))) return fail(404, "Spice not found.");
  return json({ ok: true });
});
