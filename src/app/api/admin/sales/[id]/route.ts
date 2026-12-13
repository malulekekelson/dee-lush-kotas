import { getDb } from "@/db/client";
import { deleteSale, updateSale } from "@/db/sales";
import { adminHandler, type IdParams } from "@/lib/server/admin";
import { fail, json, parseBody, parseId } from "@/lib/server/http";
import { saleSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const PATCH = adminHandler(async (req: Request, ctx: IdParams) => {
  const id = parseId((await ctx.params).id);
  if (!id) return fail(404, "Sale not found.");
  const parsed = await parseBody(req, saleSchema);
  if (!parsed.ok) return parsed.response;
  const sale = await updateSale(await getDb(), id, parsed.data);
  if (!sale) return fail(404, "Sale not found — it may have been deleted.");
  return json({ sale });
});

export const DELETE = adminHandler(async (_req: Request, ctx: IdParams) => {
  const id = parseId((await ctx.params).id);
  if (!id || !(await deleteSale(await getDb(), id))) return fail(404, "Sale not found.");
  return json({ ok: true });
});
