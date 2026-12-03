import { fail, handler, json, parseBody } from "@/lib/server/http";
import { placeOrder } from "@/lib/server/orders-service";
import { createOrderSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * Places an order. Totals are recalculated from D1 — any price the client might send is ignored.
 *  - cash:     creates a "Pending Cash" order that goes straight to the kitchen.
 *  - paystack: creates an "Awaiting payment" order and returns the Paystack checkout URL. The order
 *              only reaches the kitchen once the payment is verified server-side.
 */
export const POST = handler(async (req: Request) => {
  const parsed = await parseBody(req, createOrderSchema);
  if (!parsed.ok) return parsed.response;
  const result = await placeOrder(parsed.data, new URL(req.url).origin);
  if (!result.ok) return fail(result.status, result.error, result.errors ? { errors: result.errors } : {});
  return json({ code: result.code, paymentUrl: result.paymentUrl }, 201);
});
