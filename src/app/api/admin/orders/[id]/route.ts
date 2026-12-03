import { getDb } from "@/db/client";
import { transitionOrder } from "@/db/orders";
import { adminHandler, type IdParams } from "@/lib/server/admin";
import { fail, json, parseBody, parseId } from "@/lib/server/http";
import { orderStatusSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** One-tap status transition: Received → Preparing → Ready → Completed, or Cancel. */
export const PATCH = adminHandler(async (req: Request, ctx: IdParams) => {
  const id = parseId((await ctx.params).id);
  if (!id) return fail(404, "Order not found.");
  const parsed = await parseBody(req, orderStatusSchema);
  if (!parsed.ok) return parsed.response;
  const result = await transitionOrder(await getDb(), id, parsed.data.status);
  if (!result.ok) return fail(result.status, result.error);
  return json({ order: result.order });
});
