"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BRAND } from "@/lib/brand";
import { formatZAR } from "@/lib/money";
import { recentOrders } from "@/lib/recent-orders";
import { ORDER_STATUS_LABEL, type ApiBody, type OrderStatus } from "@/lib/types";

interface FoundOrder {
  code: string;
  status: OrderStatus;
  totalCents: number;
  createdAt: string;
}

const placedAt = (iso: string) =>
  new Date(iso).toLocaleString("en-ZA", { timeZone: "Africa/Johannesburg", weekday: "short", hour: "2-digit", minute: "2-digit" });

export default function TrackPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [saved, setSaved] = useState<string[]>([]);
  useEffect(() => setSaved(recentOrders().map((o) => o.code)), []);

  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [found, setFound] = useState<FoundOrder[] | null>(null);
  const [findError, setFindError] = useState<string | null>(null);
  const [finding, setFinding] = useState(false);

  // Pre-fill from the details saved at checkout on this device.
  useEffect(() => {
    try {
      const d = JSON.parse(localStorage.getItem("dlk-checkout-v1") ?? "{}") as Record<string, string>;
      if (d.phone) setPhone(d.phone);
      if (d.name) setName(d.name);
    } catch {
      /* ignore */
    }
  }, []);

  async function lookup(e: React.FormEvent) {
    e.preventDefault();
    let c = code.trim().toUpperCase().replace(/\s+/g, "");
    if (!c.startsWith("DLK-")) c = `DLK-${c.replace(/^DLK/, "")}`;
    if (!/^DLK-[A-HJ-NP-Z2-9]{6}$/.test(c)) {
      setError("Order codes look like DLK-7KQ2MX.");
      return;
    }
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/orders/${c}`, { cache: "no-store" }).catch(() => null);
    setBusy(false);
    if (res?.ok) router.push(`/order/${c}`);
    else setError("We couldn't find that order. Check the code and try again.");
  }

  async function findByPhone(e: React.FormEvent) {
    e.preventDefault();
    setFinding(true);
    setFindError(null);
    setFound(null);
    try {
      const res = await fetch("/api/orders/lookup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ phone, name }),
      });
      const body = (await res.json()) as ApiBody;
      if (!res.ok) {
        setFindError(body.error ?? "Something went wrong. Please try again.");
        return;
      }
      const orders = body.orders as FoundOrder[];
      if (orders.length === 1) router.push(`/order/${orders[0].code}`);
      else setFound(orders);
    } catch {
      setFindError("Network problem. Please try again.");
    } finally {
      setFinding(false);
    }
  }

  return (
    <main className="mx-auto max-w-md px-5 py-12">
      <Link href="/" className="text-sm text-gold hover:underline">
        ← {BRAND.name}
      </Link>
      <h1 className="heading mt-4 text-3xl text-gold">Track your order</h1>

      {saved.length > 0 && (
        <section className="mt-6">
          <h2 className="font-semibold">Orders on this phone</h2>
          <ul className="mt-2 space-y-2">
            {saved.map((c) => (
              <li key={c}>
                <Link
                  href={`/order/${c}`}
                  className="flex items-center justify-between rounded-xl border border-gold/40 bg-gold/10 px-4 py-3 hover:bg-gold/20"
                >
                  <span className="font-bold tracking-wider text-gold">{c}</span>
                  <span className="text-sm font-semibold text-gold">Track →</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8">
        <h2 className="font-semibold">Find it with your phone number</h2>
        <p className="mt-1 text-sm text-muted">Use the phone number and name you ordered with. Shows orders from the last 2 days.</p>
        <form onSubmit={findByPhone} className="mt-3 space-y-3">
          <input aria-label="Phone number" placeholder="Your phone number" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <input aria-label="First name" placeholder="First name" autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} />
          {findError && <p className="text-sm text-bad">{findError}</p>}
          <button className="btn-gold w-full" disabled={finding || !phone.trim() || !name.trim()}>
            {finding ? "Searching…" : "Find my order"}
          </button>
        </form>
        {found && (
          <ul className="mt-4 space-y-2">
            {found.map((o) => (
              <li key={o.code}>
                <Link href={`/order/${o.code}`} className="block rounded-xl border border-coal-3 bg-coal-2 px-4 py-3 hover:border-gold">
                  <span className="flex justify-between">
                    <span className="font-bold tracking-wider text-gold">{o.code}</span>
                    <span>{formatZAR(o.totalCents)}</span>
                  </span>
                  <span className="text-sm text-muted">
                    {placedAt(o.createdAt)} · {ORDER_STATUS_LABEL[o.status]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8 border-t border-coal-3 pt-6">
        <h2 className="font-semibold">Have your order code?</h2>
        <form onSubmit={lookup} className="mt-3 space-y-3">
          <input
            aria-label="Order code"
            placeholder="DLK-7KQ2MX"
            autoCapitalize="characters"
            className="text-lg uppercase tracking-widest"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          {error && <p className="text-sm text-bad">{error}</p>}
          <button className="btn w-full border border-coal-3 bg-coal-2 hover:border-gold" disabled={busy || !code.trim()}>
            {busy ? "Looking…" : "Track order"}
          </button>
        </form>
      </section>

      <p className="mt-8 text-center text-sm text-muted">
        Still stuck?{" "}
        <a className="text-gold hover:underline" href={`https://wa.me/${BRAND.whatsapp.number}`} target="_blank" rel="noopener noreferrer">
          WhatsApp us
        </a>{" "}
        and we&apos;ll find it for you.
      </p>
    </main>
  );
}
