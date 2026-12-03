"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ApiBody } from "@/lib/types";

export function AdminLogin({ slug }: { slug: string }) {
  const router = useRouter();
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, passcode }),
      });
      const body = (await res.json().catch(() => ({}))) as ApiBody;
      if (!res.ok) {
        setError(body.error ?? "Sign-in failed.");
        return;
      }
      setPasscode("");
      router.refresh();
    } catch {
      setError("Network problem.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5">
      <h1 className="heading text-2xl text-gold">Kitchen sign-in</h1>
      <form onSubmit={submit} className="mt-6 space-y-3">
        <input
          type="password"
          autoComplete="current-password"
          aria-label="Passcode"
          placeholder="Passcode"
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          autoFocus
        />
        {error && <p className="text-sm text-bad">{error}</p>}
        <button className="btn-gold w-full" disabled={busy || !passcode}>
          {busy ? "Checking…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
