"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BRAND } from "@/lib/brand";

export function AdminNav({ base }: { base: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const links = [
    { href: base, label: "Orders" },
    { href: `${base}/sales`, label: "Sales" },
    { href: `${base}/stock`, label: "Stock" },
    { href: `${base}/menu`, label: "Menu" },
    { href: `${base}/settings`, label: "Shop" },
  ];

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-30 border-b border-coal-3 bg-ink/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-2 overflow-x-auto px-4 py-3">
        <span className="heading mr-2 shrink-0 text-gold">{BRAND.name}</span>
        {links.map((l) => {
          const active = l.href === base ? pathname === base : pathname.startsWith(l.href);
          return (
            <Link
              key={l.href}
              href={l.href}
              className={`chip shrink-0 ${active ? "border-gold bg-gold font-semibold text-ink" : "border-coal-3 bg-coal-2 hover:border-gold/60"}`}
            >
              {l.label}
            </Link>
          );
        })}
        <button onClick={logout} className="chip ml-auto shrink-0 border-coal-3 text-muted hover:text-cream">
          Sign out
        </button>
      </div>
    </header>
  );
}
