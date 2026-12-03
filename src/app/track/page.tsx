"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BRAND } from "@/lib/brand";

export default function TrackPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

  return (
    <main className="mx-auto max-w-md px-5 py-12">
      <Link href="/" className="text-sm text-gold hover:underline">
        ← {BRAND.name}
      </Link>
      <h1 className="heading mt-4 text-3xl text-gold">Track your order</h1>
      <p className="mt-2 text-muted">Enter the order code shown after checkout.</p>
      <form onSubmit={lookup} className="mt-6 space-y-3">
        <input
          aria-label="Order code"
          placeholder="DLK-7KQ2MX"
          autoCapitalize="characters"
          className="text-lg uppercase tracking-widest"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        {error && <p className="text-sm text-bad">{error}</p>}
        <button className="btn-gold w-full" disabled={busy || !code.trim()}>
          {busy ? "Looking…" : "Track order"}
        </button>
      </form>
    </main>
  );
}
