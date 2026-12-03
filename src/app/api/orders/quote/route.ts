import { handler, json, parseBody } from "@/lib/server/http";
import { quoteCart } from "@/lib/server/orders-service";
import { quoteSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Re-prices a cart on the server (used by checkout to show the authoritative total). */
export const POST = handler(async (req: Request) => {
  const parsed = await parseBody(req, quoteSchema);
  if (!parsed.ok) return parsed.response;
  const result = await quoteCart(parsed.data.lines, parsed.data.fulfillment);
  if (!result.ok) return json({ error: result.errors[0], errors: result.errors }, 422);
  return json({ quote: result.quote, status: result.shop.status });
});
