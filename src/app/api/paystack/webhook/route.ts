import { getEnv, nowIso } from "@/db/client";
import { confirmPaystackPayment, verifyWebhookSignature } from "@/lib/server/paystack";

export const dynamic = "force-dynamic";

interface PaystackEvent {
  event: string;
  data?: { id?: number; reference?: string; status?: string };
}

/**
 * Paystack webhook. Set the URL in Paystack Dashboard → Settings → API Keys & Webhooks:
 *   https://<your-domain>/api/paystack/webhook
 *
 * Safety:
 *  - The x-paystack-signature HMAC-SHA512 is checked against the raw body before anything else.
 *  - The event itself is never trusted for the amount: confirmPaystackPayment re-verifies the
 *    transaction with Paystack and compares it with the D1 order total.
 *  - Duplicate deliveries are harmless: processed events are recorded in paystack_events and the
 *    order update is conditional (payment_status <> 'paid').
 */
export async function POST(req: Request): Promise<Response> {
  const env = await getEnv();
  const raw = await req.text();
  if (raw.length > 256 * 1024) return new Response("Payload too large", { status: 413 });

  const valid = await verifyWebhookSignature(env.PAYSTACK_SECRET_KEY, raw, req.headers.get("x-paystack-signature"));
  if (!valid) return new Response("Invalid signature", { status: 401 });

  let evt: PaystackEvent;
  try {
    evt = JSON.parse(raw) as PaystackEvent;
  } catch {
    return new Response("Bad payload", { status: 400 });
  }

  const reference = evt.data?.reference;
  if (evt.event !== "charge.success" || !reference) {
    return new Response("Ignored", { status: 200 }); // acknowledge events we don't act on
  }

  const eventKey = `${evt.event}:${evt.data?.id ?? "?"}:${reference}`;
  const seen = await env.DB.prepare("SELECT 1 FROM paystack_events WHERE event_key = ?").bind(eventKey).first();
  if (seen) return new Response("Duplicate", { status: 200 });

  try {
    const result = await confirmPaystackPayment(env.DB, env.PAYSTACK_SECRET_KEY, reference);
    if (result.state === "unknown") {
      // Not one of ours (e.g. another integration on the same Paystack account).
      return new Response("Unknown reference", { status: 200 });
    }
  } catch (err) {
    // Let Paystack retry later; nothing has been recorded yet.
    console.error("[paystack] webhook processing failed", err);
    return new Response("Retry", { status: 500 });
  }

  await env.DB.prepare("INSERT OR IGNORE INTO paystack_events (event_key, reference, event, received_at) VALUES (?, ?, ?, ?)")
    .bind(eventKey, reference, evt.event, nowIso())
    .run();
  return new Response("OK", { status: 200 });
}
