import { getOrderByReference, markPaystackFailed, markPaystackPaid } from "@/db/orders";

// Paystack REST client (https://paystack.com/docs/api/transaction).
// ZAR amounts are sent in the subunit (cents), which is exactly how we store prices.

const API = "https://api.paystack.co";

interface PaystackEnvelope<T> {
  status: boolean;
  message: string;
  data: T;
}

export class PaystackError extends Error {}

async function call<T>(secretKey: string, path: string, init: RequestInit = {}): Promise<T> {
  if (!secretKey) throw new PaystackError("PAYSTACK_SECRET_KEY is not configured.");
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${secretKey}`, "Content-Type": "application/json", ...init.headers },
    signal: AbortSignal.timeout(15_000),
  });
  let body: PaystackEnvelope<T> | null = null;
  try {
    body = (await res.json()) as PaystackEnvelope<T>;
  } catch {
    /* non-JSON error page */
  }
  if (!res.ok || !body?.status) {
    throw new PaystackError(`Paystack ${path} failed (${res.status}): ${body?.message ?? "no response body"}`);
  }
  return body.data;
}

export async function initializeTransaction(
  secretKey: string,
  input: { email: string; amountCents: number; reference: string; callbackUrl: string; metadata: Record<string, unknown> },
): Promise<{ authorizationUrl: string; accessCode: string; reference: string }> {
  const data = await call<{ authorization_url: string; access_code: string; reference: string }>(secretKey, "/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({
      email: input.email,
      amount: input.amountCents,
      currency: "ZAR",
      reference: input.reference,
      callback_url: input.callbackUrl,
      metadata: input.metadata,
    }),
  });
  return { authorizationUrl: data.authorization_url, accessCode: data.access_code, reference: data.reference };
}

export interface PaystackTransaction {
  id: number;
  status: "success" | "failed" | "abandoned" | "ongoing" | "pending" | "processing" | "queued" | "reversed";
  reference: string;
  amount: number;
  currency: string;
  paid_at: string | null;
}

export async function verifyTransaction(secretKey: string, reference: string): Promise<PaystackTransaction> {
  return call<PaystackTransaction>(secretKey, `/transaction/verify/${encodeURIComponent(reference)}`);
}

/** Validates the x-paystack-signature header: HMAC-SHA512 of the raw body, keyed with the secret key. */
export async function verifyWebhookSignature(secretKey: string, rawBody: string, signature: string | null): Promise<boolean> {
  if (!secretKey || !signature || !/^[0-9a-f]{128}$/i.test(signature)) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secretKey), { name: "HMAC", hash: "SHA-512" }, false, [
    "verify",
  ]);
  const sigBytes = new Uint8Array(signature.match(/../g)!.map((h) => parseInt(h, 16)));
  return crypto.subtle.verify("HMAC", key, sigBytes, new TextEncoder().encode(rawBody));
}

export type ConfirmResult =
  | { state: "paid"; code: string; changed: boolean }
  | { state: "pending" | "failed"; code: string }
  | { state: "mismatch"; code: string }
  | { state: "unknown" };

/**
 * The single place where an online order becomes "paid": asks Paystack for the transaction
 * (server-to-server), checks reference, amount and currency against D1, then flips the order
 * idempotently. Called by both the browser-return verify route and the webhook.
 */
export async function confirmPaystackPayment(db: D1Database, secretKey: string, reference: string): Promise<ConfirmResult> {
  const order = await getOrderByReference(db, reference);
  if (!order) return { state: "unknown" };
  if (order.payment_status === "paid") return { state: "paid", code: order.code, changed: false };

  const tx = await verifyTransaction(secretKey, reference);
  if (tx.reference !== reference) return { state: "unknown" };

  if (tx.status === "success") {
    if (tx.amount !== order.total_cents || tx.currency !== "ZAR") {
      console.error("[paystack] amount/currency mismatch", { reference, expected: order.total_cents, got: tx.amount, currency: tx.currency });
      return { state: "mismatch", code: order.code };
    }
    const changed = await markPaystackPaid(db, reference, tx.paid_at ?? new Date().toISOString());
    return { state: "paid", code: order.code, changed };
  }
  if (tx.status === "failed" || tx.status === "abandoned" || tx.status === "reversed") {
    // "abandoned" just means the checkout wasn't completed yet; keep the order payable.
    if (tx.status !== "abandoned") await markPaystackFailed(db, reference);
    return { state: tx.status === "abandoned" ? "pending" : "failed", code: order.code };
  }
  return { state: "pending", code: order.code };
}
