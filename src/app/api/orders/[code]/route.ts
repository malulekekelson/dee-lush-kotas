import { getDb } from "@/db/client";
import { getPublicOrder } from "@/db/orders";
import { fail, handler, json } from "@/lib/server/http";
import { ORDER_CODE_PATTERN } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Order tracking by code. Returns only non-sensitive fields (first name, items, status). */
export const GET = handler(async (_req: Request, ctx: { params: Promise<{ code: string }> }) => {
  const code = (await ctx.params).code.toUpperCase();
  if (!ORDER_CODE_PATTERN.test(code)) return fail(404, "Order not found.");
  const order = await getPublicOrder(await getDb(), code);
  if (!order) return fail(404, "Order not found.");
  return json(order);
});
