import { getEnv } from "@/db/client";
import { loadMenu } from "@/db/menu";
import { cancelUnpaidOrder, createOrder, setPaystackAccessCode } from "@/db/orders";
import { loadShopInfo } from "@/db/settings";
import { priceCart, type PriceResult } from "@/lib/pricing";
import type { CartLineInput, Fulfillment } from "@/lib/types";
import type { CreateOrderInput } from "@/lib/validation";
import { initializeTransaction } from "./paystack";

/** Authoritative server-side quote: fresh menu + settings from D1, never client prices. */
export async function quoteCart(lines: CartLineInput[], fulfillment: Fulfillment): Promise<PriceResult & { shop: Awaited<ReturnType<typeof loadShopInfo>> }> {
  const env = await getEnv();
  const [menu, shop] = await Promise.all([loadMenu(env.DB, env.MEDIA_BASE_URL), loadShopInfo(env.DB)]);
  const result = priceCart(menu, lines, {
    fulfillment,
    deliveryFeeCents: shop.deliveryFeeCents,
    maxSauces: shop.maxSauces,
    maxSpices: shop.maxSpices,
  });
  return { ...result, shop };
}

export type PlaceOrderResult =
  | { ok: true; code: string; paymentUrl: string | null }
  | { ok: false; status: number; error: string; errors?: string[] };

export async function placeOrder(input: CreateOrderInput, siteUrlFallback: string): Promise<PlaceOrderResult> {
  const env = await getEnv();
  const priced = await quoteCart(input.lines, input.fulfillment);
  const { shop } = priced;

  if (shop.status.orderMode === "unavailable") {
    return { ok: false, status: 409, error: "Sorry — we're not taking orders right now." };
  }
  if (input.paymentMethod === "paystack" && !shop.onlinePaymentsEnabled) {
    return {
      ok: false,
      status: 409,
      error: "Online payment is temporarily unavailable — it will be back soon. Please choose Cash in Person.",
    };
  }
  if (input.fulfillment === "delivery" && !shop.deliveryEnabled) {
    return { ok: false, status: 409, error: "Delivery is unavailable right now — please choose collection." };
  }
  if (!priced.ok) {
    return { ok: false, status: 422, error: priced.errors[0], errors: priced.errors };
  }

  const order = await createOrder(env.DB, {
    customerName: input.customerName,
    customerPhone: input.customerPhone,
    customerEmail: input.customerEmail,
    fulfillment: input.fulfillment,
    deliveryAddress: input.fulfillment === "delivery" ? input.deliveryAddress : null,
    notes: input.notes,
    isPreorder: shop.status.orderMode === "preorder",
    paymentMethod: input.paymentMethod,
    cashChangeForCents:
      input.paymentMethod === "cash" && input.cashChangeForCents && input.cashChangeForCents > priced.quote.totalCents
        ? input.cashChangeForCents
        : null,
    quote: priced.quote,
  });

  if (input.paymentMethod === "cash") return { ok: true, code: order.code, paymentUrl: null };

  // Online payment: initialise with Paystack using the SERVER total.
  const siteUrl = (env.SITE_URL || siteUrlFallback).replace(/\/+$/, "");
  try {
    const tx = await initializeTransaction(env.PAYSTACK_SECRET_KEY, {
      email: input.customerEmail!,
      amountCents: priced.quote.totalCents,
      reference: order.reference!,
      callbackUrl: `${siteUrl}/order/${order.code}`,
      metadata: {
        order_code: order.code,
        custom_fields: [
          { display_name: "Order", variable_name: "order_code", value: order.code },
          { display_name: "Customer", variable_name: "customer_name", value: input.customerName },
          { display_name: "Phone", variable_name: "customer_phone", value: input.customerPhone },
        ],
      },
    });
    await setPaystackAccessCode(env.DB, order.id, tx.accessCode);
    return { ok: true, code: order.code, paymentUrl: tx.authorizationUrl };
  } catch (err) {
    console.error("[paystack] initialize failed", err);
    await cancelUnpaidOrder(env.DB, order.id);
    return {
      ok: false,
      status: 502,
      error: "We couldn't start the online payment. Please try again or choose Cash in Person.",
    };
  }
}
