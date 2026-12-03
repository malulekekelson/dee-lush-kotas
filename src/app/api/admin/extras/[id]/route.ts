import { getDb } from "@/db/client";
import { updateExtra } from "@/db/menu";
import { adminHandler, type IdParams } from "@/lib/server/admin";
import { fail, json, parseBody, parseId } from "@/lib/server/http";
import { extraPatchSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const PATCH = adminHandler(async (req: Request, ctx: IdParams) => {
  const id = parseId((await ctx.params).id);
  if (!id) return fail(404, "Add-on not found.");
  const parsed = await parseBody(req, extraPatchSchema);
  if (!parsed.ok) return parsed.response;
  const changed = await updateExtra(await getDb(), id, parsed.data);
  if (!changed) return fail(404, "Add-on not found.");
  return json({ ok: true });
});
