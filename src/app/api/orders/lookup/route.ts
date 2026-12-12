import { getDb } from "@/db/client";
import { allowOrderLookup, findRecentOrders } from "@/db/orders";
import { clientIp, fail, handler, json, parseBody } from "@/lib/server/http";
import { orderLookupSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const LOOKBACK_MS = 48 * 60 * 60 * 1000;

/**
 * "Find my order": phone number + first name → order codes from the last 48 hours.
 * Throttled per IP, and the same "not found" answer is given whether or not the number exists.
 */
export const POST = handler(async (req: Request) => {
  const parsed = await parseBody(req, orderLookupSchema, 2048);
  if (!parsed.ok) return parsed.response;
  const db = await getDb();
  if (!(await allowOrderLookup(db, clientIp(req)))) {
    return fail(429, "Too many searches. Please wait 15 minutes, or WhatsApp us and we'll find your order.");
  }
  const since = new Date(Date.now() - LOOKBACK_MS).toISOString();
  const orders = await findRecentOrders(db, parsed.data.phone, parsed.data.name, since);
  if (orders.length === 0) {
    return fail(404, "We couldn't find a recent order for that phone number and name. Check both match what you entered at checkout.");
  }
  return json({ orders });
});
