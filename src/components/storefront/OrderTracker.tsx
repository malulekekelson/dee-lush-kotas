"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { WhatsAppIcon, whatsappUrl } from "@/components/ui/WhatsApp";
import { BRAND } from "@/lib/brand";
import { formatZAR } from "@/lib/money";
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL, type ApiBody, type OrderStatus, type PublicOrder } from "@/lib/types";
import { LineDetails } from "./CartSheet";

const STEPS: OrderStatus[] = ["received", "preparing", "ready", "completed"];
const TERMINAL: OrderStatus[] = ["completed", "cancelled"];

export function OrderTracker({ initial, reference }: { initial: PublicOrder; reference: string | null }) {
  const [order, setOrder] = useState(initial);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(reference ? "Confirming your payment…" : null);
  const verified = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/orders/${order.code}`, { cache: "no-store" });
      if (res.ok) setOrder(await res.json());
    } catch {
      /* ignore transient errors */
    }
  }, [order.code]);

  // Returning from Paystack: ask the server to verify the transaction (server-to-server).
  useEffect(() => {
    if (!reference || verified.current) return;
    verified.current = true;
    (async () => {
      try {
        const res = await fetch(`/api/paystack/verify?reference=${encodeURIComponent(reference)}`, { cache: "no-store" });
        const body = (await res.json()) as ApiBody;
        if (res.ok && body.state === "paid") setVerifyMsg(null);
        else if (res.ok && body.state === "failed") setVerifyMsg("Your payment didn't go through. You can try again below.");
        else if (res.ok && body.state === "pending") setVerifyMsg("Payment not completed yet. If you paid, this page will update shortly.");
        else if (res.ok && body.state === "mismatch") setVerifyMsg("We couldn't match your payment to this order. Please call us.");
        else setVerifyMsg(body.error ?? "We'll confirm your payment shortly.");
      } catch {
        setVerifyMsg("We'll confirm your payment shortly.");
      }
      // Drop ?reference from the URL so a refresh doesn't re-verify.
      window.history.replaceState(null, "", `/order/${order.code}`);
      refresh();
    })();
  }, [reference, order.code, refresh]);

  useEffect(() => {
    if (TERMINAL.includes(order.status)) return;
    const id = setInterval(refresh, 10_000);
    return () => clearInterval(id);
  }, [order.status, refresh]);

  const stepIndex = STEPS.indexOf(order.status);
  const awaitingPayment = order.status === "pending_payment";

  return (
    <div className="mx-auto max-w-xl px-5 py-8">
      <Link href="/" className="text-sm text-gold hover:underline">
        ← Back to menu
      </Link>
      <div className="mt-4 card p-6">
        <p className="text-sm text-muted">Order</p>
        <h1 className="heading text-3xl text-gold">{order.code}</h1>
        <p className="mt-1 text-muted">
          {order.firstName ? `Thanks, ${order.firstName}! ` : ""}
          {order.fulfillment === "collection" ? `Collection at ${BRAND.addressShort}.` : "Delivery inside Molware Estate."}
          {order.isPreorder && " Pre-order — we'll prepare it when we open."}
        </p>

        {verifyMsg && <p className="mt-4 rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm text-warn">{verifyMsg}</p>}

        {order.status === "cancelled" ? (
          <p className="mt-6 rounded-xl border border-bad/40 bg-bad/10 p-4 font-semibold text-bad">This order was cancelled. Please call us if you have questions.</p>
        ) : awaitingPayment ? (
          <div className="mt-6 rounded-xl border border-coal-3 bg-coal-2 p-4">
            <p className="font-semibold">Awaiting online payment</p>
            <p className="mt-1 text-sm text-muted">
              {order.paymentUrl
                ? "Your order goes to the kitchen as soon as Paystack confirms payment."
                : "Online payment is temporarily unavailable. Please place a new order and pay cash in person, or contact us."}
            </p>
            {order.paymentUrl && (
              <a href={order.paymentUrl} className="btn-gold mt-3 w-full">
                Complete payment · {formatZAR(order.totalCents)}
              </a>
            )}
          </div>
        ) : (
          <ol className="mt-6 grid grid-cols-4 gap-2" aria-label="Order progress">
            {STEPS.map((s, i) => {
              const done = i <= stepIndex;
              return (
                <li key={s} className="text-center">
                  <div className={`mx-auto h-2 rounded-full ${done ? "bg-gold" : "bg-coal-3"} ${i === stepIndex && s !== "completed" ? "animate-pulse" : ""}`} />
                  <p className={`mt-2 text-xs sm:text-sm ${done ? "font-semibold text-cream" : "text-muted"}`}>{ORDER_STATUS_LABEL[s]}</p>
                </li>
              );
            })}
          </ol>
        )}
        {order.status === "ready" && (
          <p className="mt-4 text-center font-semibold text-ok">
            {order.fulfillment === "collection" ? "Your order is ready for collection! 🎉" : "Your order is on its way! 🎉"}
          </p>
        )}

        <ul className="mt-6 divide-y divide-coal-3 border-t border-coal-3">
          {order.items.map((it, idx) => (
            <li key={idx} className="flex justify-between gap-3 py-3">
              <div>
                <p className="font-semibold">
                  {it.quantity}× {it.name}
                </p>
                <LineDetails line={it} />
              </div>
              <span className="shrink-0">{formatZAR(it.lineTotalCents)}</span>
            </li>
          ))}
        </ul>
        <div className="space-y-1 border-t border-coal-3 pt-3 text-sm">
          {order.deliveryFeeCents > 0 && (
            <div className="flex justify-between text-muted">
              <span>Delivery</span>
              <span>{formatZAR(order.deliveryFeeCents)}</span>
            </div>
          )}
          <div className="flex justify-between text-lg font-bold">
            <span>Total</span>
            <span className="text-gold">{formatZAR(order.totalCents)}</span>
          </div>
          <p className="text-muted">
            {order.paymentMethod === "paystack" ? "Paystack (online)" : "Cash in person"} · {PAYMENT_STATUS_LABEL[order.paymentStatus]}
          </p>
        </div>
      </div>
      <p className="mt-6 text-center text-sm text-muted">
        Questions? Call{" "}
        {BRAND.phones.map((p, i) => (
          <span key={p.tel}>
            {i > 0 && " / "}
            <a className="text-gold hover:underline" href={`tel:${p.tel}`}>
              {p.display}
            </a>
          </span>
        ))}
        . Keep your code <strong className="text-cream">{order.code}</strong> to track this order.
      </p>
      <a
        href={whatsappUrl(`Hi Dee-Lush Kota's, I have a question about my order ${order.code}.`)}
        target="_blank"
        rel="noopener noreferrer"
        className="btn mx-auto mt-4 flex w-full max-w-xs bg-[#25D366] text-white hover:bg-[#1ebe5b]"
      >
        <WhatsAppIcon /> WhatsApp us about this order
      </a>
    </div>
  );
}
