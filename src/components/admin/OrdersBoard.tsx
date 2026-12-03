"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LineDetails } from "@/components/storefront/CartSheet";
import { formatZAR } from "@/lib/money";
import {
  CANCELLABLE,
  NEXT_STATUS,
  ORDER_STATUS_LABEL,
  type AdminOrder,
  type DailySummary,
  type OrderStatus,
  type PaymentMethod,
} from "@/lib/types";
import { adminFetch, jsonBody } from "./api";

type StatusFilter = "active" | "all" | OrderStatus;
const STATUS_TABS: { value: StatusFilter; label: string }[] = [
  { value: "active", label: "Kitchen queue" },
  { value: "pending_payment", label: "Awaiting payment" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "all", label: "All" },
];

function sastToday(): string {
  return new Date(Date.now() + 2 * 3600_000).toISOString().slice(0, 10);
}

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Johannesburg" });
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("en-ZA", { day: "numeric", month: "short", timeZone: "Africa/Johannesburg" });

function beep() {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g);
    g.connect(ctx.destination);
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.15, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    o.start();
    o.stop(ctx.currentTime + 0.6);
  } catch {
    /* audio blocked until user interaction */
  }
}

export function OrdersBoard() {
  const [date, setDate] = useState(sastToday);
  const [status, setStatus] = useState<StatusFilter>("active");
  const [payment, setPayment] = useState<"all" | PaymentMethod>("all");
  const [orders, setOrders] = useState<AdminOrder[] | null>(null);
  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [sound, setSound] = useState(true);
  const knownIds = useRef<Set<number> | null>(null);

  const load = useCallback(async () => {
    try {
      const q = new URLSearchParams({ date, status, payment });
      const [o, s] = await Promise.all([
        adminFetch<{ orders: AdminOrder[] }>(`/orders?${q}`),
        adminFetch<DailySummary>(`/summary?date=${date}`),
      ]);
      // Chime when a new order lands in the kitchen queue.
      if (status === "active") {
        const ids = new Set(o.orders.map((x) => x.id));
        if (knownIds.current && sound && [...ids].some((id) => !knownIds.current!.has(id))) beep();
        knownIds.current = ids;
      }
      setOrders(o.orders);
      setSummary(s);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [date, status, payment, sound]);

  useEffect(() => {
    knownIds.current = null;
    setOrders(null);
  }, [date, status, payment]);

  useEffect(() => {
    load();
    const id = setInterval(load, 15_000);
    return () => clearInterval(id);
  }, [load]);

  async function move(order: AdminOrder, next: OrderStatus) {
    if (next === "cancelled" && !confirm(`Cancel order ${order.code}?${order.paymentStatus === "paid" && order.paymentMethod === "paystack" ? "\n\nIt was paid online — refund it from the Paystack dashboard." : ""}`)) return;
    setBusyId(order.id);
    try {
      const { order: updated } = await adminFetch<{ order: AdminOrder }>(`/orders/${order.id}`, { method: "PATCH", body: jsonBody({ status: next }) });
      setOrders((prev) => prev?.map((o) => (o.id === updated.id ? updated : o)) ?? null);
      load();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Summary */}
      <section>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h1 className="heading text-2xl text-gold">Orders</h1>
          <input type="date" value={date} max={sastToday()} onChange={(e) => e.target.value && setDate(e.target.value)} className="w-auto py-1.5" />
          <label className="ml-auto flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} /> New-order chime
          </label>
        </div>
        {summary && (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Total orders" value={String(summary.totalOrders)} sub={`${summary.activeOrders} active · ${summary.completedOrders} done`} />
            <Stat label="Paystack revenue" value={formatZAR(summary.paystackRevenueCents)} sub={`${summary.paystackOrders} paid online`} />
            <Stat label="Cash orders" value={String(summary.cashOrders)} sub={`${formatZAR(summary.cashTotalCents)} · ${formatZAR(summary.cashCollectedCents)} collected`} />
            <Stat label="Cancelled / unpaid" value={`${summary.cancelledOrders} / ${summary.awaitingPayment}`} sub="cancelled / awaiting payment" />
          </div>
        )}
      </section>

      {/* Filters */}
      <section className="flex flex-wrap gap-2">
        {STATUS_TABS.map((t) => (
          <button
            key={t.value}
            onClick={() => setStatus(t.value)}
            className={`chip ${status === t.value ? "border-gold bg-gold font-semibold text-ink" : "border-coal-3 bg-coal-2"}`}
          >
            {t.label}
          </button>
        ))}
        <select value={payment} onChange={(e) => setPayment(e.target.value as typeof payment)} className="ml-auto w-auto py-1.5">
          <option value="all">All payments</option>
          <option value="paystack">Paystack</option>
          <option value="cash">Cash</option>
        </select>
      </section>

      {error && <p className="rounded-xl border border-bad/40 bg-bad/10 p-3 text-bad">{error}</p>}
      {orders === null ? (
        <p className="text-muted">Loading…</p>
      ) : orders.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-coal-3 p-10 text-center text-muted">No orders here.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {orders.map((o) => (
            <OrderCard key={o.id} order={o} busy={busyId === o.id} onMove={(s) => move(o, s)} />
          ))}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold text-cream">{value}</p>
      <p className="mt-0.5 text-xs text-muted">{sub}</p>
    </div>
  );
}

function PaymentPill({ order }: { order: AdminOrder }) {
  const label =
    order.paymentStatus === "paid"
      ? order.paymentMethod === "cash"
        ? "Paid (cash)"
        : "Paid"
      : order.paymentStatus === "pending_cash"
        ? "Pending Cash"
        : order.paymentStatus === "failed"
          ? "Payment failed"
          : "Unpaid";
  const color =
    order.paymentStatus === "paid" ? "border-ok/40 bg-ok/10 text-ok" : order.paymentStatus === "pending_cash" ? "border-warn/40 bg-warn/10 text-warn" : "border-bad/40 bg-bad/10 text-bad";
  return (
    <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${color}`}>
      {order.paymentMethod === "paystack" ? "Paystack" : "Cash"} · {label}
    </span>
  );
}

const STATUS_COLOR: Record<OrderStatus, string> = {
  pending_payment: "text-muted",
  received: "text-gold",
  preparing: "text-warn",
  ready: "text-ok",
  completed: "text-muted",
  cancelled: "text-bad",
};

function OrderCard({ order, busy, onMove }: { order: AdminOrder; busy: boolean; onMove: (s: OrderStatus) => void }) {
  const next = NEXT_STATUS[order.status];
  const canCancel = CANCELLABLE.includes(order.status);
  return (
    <article className={`card flex flex-col p-4 ${order.status === "received" ? "border-gold/60" : ""}`}>
      <header className="flex items-start justify-between gap-2">
        <div>
          <p className="heading text-lg text-cream">{order.code}</p>
          <p className="text-xs text-muted">
            {fmtDay(order.createdAt)} {fmtTime(order.createdAt)}
            {order.isPreorder && <span className="ml-2 rounded bg-warn/20 px-1.5 py-0.5 font-semibold text-warn">PRE-ORDER</span>}
          </p>
        </div>
        <span className={`text-sm font-bold uppercase ${STATUS_COLOR[order.status]}`}>{ORDER_STATUS_LABEL[order.status]}</span>
      </header>

      <div className="mt-3 text-sm">
        <p className="font-semibold">{order.customerName}</p>
        <a href={`tel:${order.customerPhone}`} className="text-gold hover:underline">
          {order.customerPhone}
        </a>
        <p className="mt-1 text-muted">
          {order.fulfillment === "collection" ? "Collection" : `Delivery → ${order.deliveryAddress ?? "?"}`}
        </p>
      </div>

      <ul className="mt-3 space-y-2 border-t border-coal-3 pt-3 text-sm">
        {order.items.map((it, i) => (
          <li key={i}>
            <p className="font-semibold">
              {it.quantity}× {it.name}
            </p>
            <LineDetails line={it} />
          </li>
        ))}
      </ul>
      {order.notes && <p className="mt-2 rounded-lg bg-coal-2 p-2 text-sm italic text-cream/90">📝 {order.notes}</p>}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-coal-3 pt-3">
        <PaymentPill order={order} />
        <span className="font-bold text-gold">{formatZAR(order.totalCents)}</span>
      </div>
      {order.paymentMethod === "cash" && order.cashChangeForCents && (
        <p className="mt-1 text-right text-xs text-warn">
          Pays with {formatZAR(order.cashChangeForCents)} → change {formatZAR(order.cashChangeForCents - order.totalCents)}
        </p>
      )}

      {(next || canCancel) && (
        <div className="mt-4 flex gap-2">
          {next && order.status !== "pending_payment" && (
            <button className="btn-gold flex-1 py-3" disabled={busy} onClick={() => onMove(next)}>
              {next === "completed" && order.paymentMethod === "cash" && order.paymentStatus !== "paid"
                ? "Cash received · Complete"
                : `Mark ${ORDER_STATUS_LABEL[next]}`}
            </button>
          )}
          {canCancel && (
            <button className="btn-danger" disabled={busy} onClick={() => onMove("cancelled")}>
              Cancel
            </button>
          )}
        </div>
      )}
    </article>
  );
}
