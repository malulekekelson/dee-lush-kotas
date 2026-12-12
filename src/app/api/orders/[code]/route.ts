import { getDb } from "@/db/client";
import { getPublicOrder } from "@/db/orders";
import { loadShopInfo } from "@/db/settings";
import { fail, handler, json } from "@/lib/server/http";
import { ORDER_CODE_PATTERN } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Order tracking by code. Returns only non-sensitive fields (first name, items, status). */
export const GET = handler(async (_req: Request, ctx: { params: Promise<{ code: string }> }) => {
  const code = (await ctx.params).code.toUpperCase();
  if (!ORDER_CODE_PATTERN.test(code)) return fail(404, "Order not found.");
  const db = await getDb();
  const order = await getPublicOrder(db, code);
  if (!order) return fail(404, "Order not found.");
  // While online payments are switched off, don't offer to resume an unpaid online checkout.
  if (order.paymentUrl && !(await loadShopInfo(db)).onlinePaymentsEnabled) order.paymentUrl = null;
  return json(order);
});
