import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OrderTracker } from "@/components/storefront/OrderTracker";
import { getDb } from "@/db/client";
import { getPublicOrder } from "@/db/orders";
import { loadShopInfo } from "@/db/settings";
import { ORDER_CODE_PATTERN } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false } };

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const code = (await params).code.toUpperCase();
  if (!ORDER_CODE_PATTERN.test(code)) notFound();
  const db = await getDb();
  const order = await getPublicOrder(db, code);
  if (!order) notFound();
  const shop = await loadShopInfo(db);
  if (order.paymentUrl && !shop.onlinePaymentsEnabled) order.paymentUrl = null;

  // Paystack appends ?trxref=...&reference=... to the callback URL.
  const sp = await searchParams;
  const ref = sp.reference ?? sp.trxref;
  const reference = typeof ref === "string" && ref.startsWith(`${code}-`) ? ref : null;

  return <OrderTracker initial={order} reference={reference} address={shop.address} deliveryArea={shop.deliveryArea} />;
}
