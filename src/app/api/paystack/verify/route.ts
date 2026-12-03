import { getEnv } from "@/db/client";
import { fail, handler, json } from "@/lib/server/http";
import { confirmPaystackPayment, PaystackError } from "@/lib/server/paystack";

export const dynamic = "force-dynamic";

const REFERENCE_PATTERN = /^DLK-[A-HJ-NP-Z2-9]{6}-[A-HJ-NP-Z2-9]{6}$/;

/**
 * Called by the order page when the customer returns from Paystack (?reference=...).
 * Verification happens server-to-server; the browser only learns the outcome.
 */
export const GET = handler(async (req: Request) => {
  const reference = new URL(req.url).searchParams.get("reference") ?? "";
  if (!REFERENCE_PATTERN.test(reference)) return fail(400, "Invalid payment reference.");
  const env = await getEnv();
  try {
    const result = await confirmPaystackPayment(env.DB, env.PAYSTACK_SECRET_KEY, reference);
    if (result.state === "unknown") return fail(404, "Payment not found.");
    return json({ state: result.state, code: result.code });
  } catch (err) {
    if (err instanceof PaystackError) {
      console.error("[paystack] verify failed", err.message);
      return fail(502, "We couldn't confirm your payment yet. It will update automatically shortly.");
    }
    throw err;
  }
});
