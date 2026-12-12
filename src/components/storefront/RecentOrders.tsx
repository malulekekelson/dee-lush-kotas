"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { recentOrders } from "@/lib/recent-orders";
import { ORDER_STATUS_LABEL, type PublicOrder } from "@/lib/types";

const ACTIVE_WINDOW_MS = 24 * 60 * 60 * 1000;

/** "Your order" bar on the menu: live orders this device placed in the last day. */
export function RecentOrders() {
  const [orders, setOrders] = useState<PublicOrder[]>([]);

  useEffect(() => {
    const cutoff = Date.now() - ACTIVE_WINDOW_MS;
    const codes = recentOrders()
      .filter((o) => o.at > cutoff)
      .slice(0, 3)
      .map((o) => o.code);
    if (codes.length === 0) return;
    let cancelled = false;
    Promise.all(
      codes.map((c) =>
        fetch(`/api/orders/${c}`, { cache: "no-store" })
          .then((r) => (r.ok ? (r.json() as Promise<PublicOrder>) : null))
          .catch(() => null),
      ),
    ).then((list) => {
      if (cancelled) return;
      setOrders(list.filter((o): o is PublicOrder => !!o && o.status !== "completed" && o.status !== "cancelled"));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (orders.length === 0) return null;
  return (
    <div className="mx-auto max-w-5xl px-5 pt-4">
      <div className="space-y-2">
        {orders.map((o) => (
          <Link
            key={o.code}
            href={`/order/${o.code}`}
            className="flex items-center justify-between gap-3 rounded-xl border border-gold/50 bg-gold/10 px-4 py-3 hover:bg-gold/20"
          >
            <span>
              <span className="text-sm text-muted">Your order </span>
              <span className="font-bold tracking-wider text-gold">{o.code}</span>
              <span className="ml-2 text-sm font-semibold text-cream">· {ORDER_STATUS_LABEL[o.status]}</span>
            </span>
            <span className="shrink-0 text-sm font-semibold text-gold">Track →</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
