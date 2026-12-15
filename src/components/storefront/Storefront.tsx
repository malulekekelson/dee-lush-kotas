"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FoodImage } from "@/components/ui/FoodImage";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { WhatsAppFloat, WhatsAppIcon, whatsappUrl } from "@/components/ui/WhatsApp";
import { BRAND, mapsUrlFor } from "@/lib/brand";
import { groupHours } from "@/lib/hours";
import { formatZAR } from "@/lib/money";
import type { CartLineInput, Menu, MenuItem, ShopInfo } from "@/lib/types";
import { CartProvider, useCart } from "./cart";
import { CartSheet } from "./CartSheet";
import { ItemCustomizer, OutOfOrderBadge } from "./ItemCustomizer";
import { RecentOrders } from "./RecentOrders";

const REFRESH_MS = 45_000;

export function Storefront(props: { initialMenu: Menu; initialShop: ShopInfo }) {
  return (
    <CartProvider>
      <StorefrontInner {...props} />
    </CartProvider>
  );
}

function StorefrontInner({ initialMenu, initialShop }: { initialMenu: Menu; initialShop: ShopInfo }) {
  const [menu, setMenu] = useState(initialMenu);
  const [shop, setShop] = useState(initialShop);
  const [selected, setSelected] = useState<MenuItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const cart = useCart();

  // Keep availability and open/closed status live without a reload.
  const refresh = useCallback(async () => {
    try {
      const [m, s] = await Promise.all([fetch("/api/menu", { cache: "no-store" }), fetch("/api/shop", { cache: "no-store" })]);
      if (m.ok) setMenu(await m.json());
      if (s.ok) setShop(await s.json());
    } catch {
      /* offline — keep showing the last data */
    }
  }, []);

  useEffect(() => {
    const id = setInterval(refresh, REFRESH_MS);
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  const canOrder = shop.status.orderMode !== "unavailable";
  const estimate = cart.lines.reduce((sum, l) => {
    const item = menu.items.find((i) => i.id === l.menuItemId);
    if (!item) return sum;
    const extras = menu.extras.filter((e) => l.extraIds.includes(e.id)).reduce((s, e) => s + e.priceCents, 0);
    return sum + (item.priceCents + extras) * l.quantity;
  }, 0);

  const onAdd = (line: CartLineInput) => {
    cart.add(line);
    setToast(`Added ${selected?.name ?? "item"}`);
    setSelected(null);
  };

  const categories = menu.categories.filter((c) => menu.items.some((i) => i.categoryId === c.id));

  return (
    <div className="pb-28">
      {/* Header */}
      <header className="relative overflow-hidden border-b border-coal-3 bg-gradient-to-b from-coal to-ink">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full border border-gold/20" />
        <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full border border-gold/10" />
        <div className="mx-auto max-w-5xl px-5 pb-6 pt-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="heading text-4xl leading-none text-gold sm:text-5xl">{BRAND.name}</h1>
              <p className="mt-2 text-lg text-cream/90">{BRAND.tagline}</p>
            </div>
            <StatusBadge status={shop.status} />
          </div>
          <p className={`mt-4 text-sm ${shop.status.state === "open" ? "text-muted" : "text-warn"}`}>{shop.status.detail}</p>
          {!shop.onlinePaymentsEnabled && (
            <p className="mt-3 inline-flex items-start gap-2 rounded-xl border border-gold/30 bg-gold/10 px-3 py-2 text-sm text-gold-soft">
              <span aria-hidden>💳</span>
              <span>Online payment is coming back soon. For now we accept cash in person — on collection or to the driver.</span>
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            <a href={mapsUrlFor(shop.address)} target="_blank" rel="noreferrer" className="chip border-coal-3 bg-coal-2 hover:border-gold/60">
              📍 {shop.address}
            </a>
            {BRAND.phones.map((p) => (
              <a key={p.tel} href={`tel:${p.tel}`} className="chip border-coal-3 bg-coal-2 hover:border-gold/60">
                📞 {p.display}
              </a>
            ))}
            <a
              href={whatsappUrl("Hi Dee-Lush Kota's! ")}
              target="_blank"
              rel="noopener noreferrer"
              className="chip border-[#25D366]/50 bg-[#25D366]/10 font-semibold text-[#4ade80] hover:bg-[#25D366]/20"
            >
              <WhatsAppIcon className="h-4 w-4" /> WhatsApp us
            </a>
          </div>
        </div>
      </header>

      {/* Category nav */}
      <nav className="sticky top-0 z-30 border-b border-coal-3 bg-ink/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl gap-2 overflow-x-auto px-5 py-3">
          {categories.map((c) => (
            <a key={c.id} href={`#cat-${c.id}`} className="chip shrink-0 border-coal-3 bg-coal-2 font-semibold hover:border-gold">
              {c.name}
            </a>
          ))}
          <Link href="/track" className="chip ml-auto shrink-0 border-coal-3 text-muted hover:text-cream">
            Track order
          </Link>
        </div>
      </nav>

      <RecentOrders />

      <main className="mx-auto max-w-5xl px-5">
        {categories.map((c) => (
          <section key={c.id} id={`cat-${c.id}`} className="scroll-mt-20 pt-8">
            <h2 className="heading mb-4 text-2xl text-gold">{c.name}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {menu.items
                .filter((i) => i.categoryId === c.id)
                .map((item) => (
                  <MenuCard key={item.id} item={item} onSelect={() => setSelected(item)} />
                ))}
            </div>
          </section>
        ))}

        {menu.sauces.length > 0 && (
          <section className="mt-10 rounded-2xl border border-coal-3 bg-coal p-5">
            <h2 className="heading text-lg text-gold">Sauces</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {menu.sauces.map((s) => (
                <span key={s.id} className={`chip border-coal-3 ${s.isAvailable ? "bg-coal-2" : "text-muted line-through"}`}>
                  {s.name}
                  {!s.isAvailable && <OutOfOrderBadge />}
                </span>
              ))}
            </div>
          </section>
        )}

        {menu.spices.length > 0 && (
          <section className="mt-4 rounded-2xl border border-coal-3 bg-coal p-5">
            <h2 className="heading text-lg text-gold">Spices</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {menu.spices.map((s) => (
                <span key={s.id} className={`chip border-coal-3 ${s.isAvailable ? "bg-coal-2" : "text-muted line-through"}`}>
                  {s.name}
                  {!s.isAvailable && <OutOfOrderBadge />}
                </span>
              ))}
            </div>
          </section>
        )}
      </main>

      <footer className="mx-auto mt-12 max-w-5xl px-5 text-sm text-muted">
        <div className="grid gap-6 border-t border-coal-3 pt-8 sm:grid-cols-3">
          <div>
            <p className="heading text-base text-gold">{BRAND.name}</p>
            <p className="mt-1">{BRAND.tagline}</p>
            <p className="mt-3">{shop.address}</p>
          </div>
          <div>
            <p className="heading mb-2 text-sm text-cream">Hours</p>
            <ul className="space-y-1">
              {groupHours(shop.hours).map((g) => (
                <li key={g.label} className="flex justify-between gap-4">
                  <span>{g.label}</span>
                  <span className="text-cream/80">{g.hours}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="heading mb-2 text-sm text-cream">Contact &amp; payment</p>
            {BRAND.phones.map((p) => (
              <a key={p.tel} className="block hover:text-gold" href={`tel:${p.tel}`}>
                {p.display}
              </a>
            ))}
            <a href={whatsappUrl()} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1.5 text-[#4ade80] hover:underline">
              <WhatsAppIcon className="h-4 w-4" /> WhatsApp {BRAND.whatsapp.display}
            </a>
            <a href={`mailto:${BRAND.email}`} className="mt-1 block hover:text-gold">
              {BRAND.email}
            </a>
            <p className="mt-2">
              {shop.onlinePaymentsEnabled ? "Pay online or cash in person." : "Cash in person — online payment coming back soon."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 py-8 text-xs">
          <span>© {new Date().getFullYear()} {BRAND.name}</span>
          <Link href="/terms" className="hover:text-gold hover:underline">
            Terms &amp; Conditions
          </Link>
          <Link href="/refunds" className="hover:text-gold hover:underline">
            Refund &amp; Cancellation Policy
          </Link>
          <Link href="/track" className="hover:text-gold hover:underline">
            Track an order
          </Link>
        </div>
      </footer>

      {/* Floating cart bar */}
      {cart.count > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button onClick={() => setCartOpen(true)} className="btn-gold mx-auto flex w-full max-w-md justify-between rounded-2xl py-4 shadow-2xl shadow-black/60">
            <span className="rounded-lg bg-ink/15 px-2 py-0.5">{cart.count}</span>
            <span>View order</span>
            <span>{formatZAR(estimate)}</span>
          </button>
        </div>
      )}

      <WhatsAppFloat raised={cart.count > 0} message="Hi Dee-Lush Kota's! " />

      {toast && (
        <div role="status" className="animate-fade fixed left-1/2 top-4 z-[60] -translate-x-1/2 rounded-full bg-cream px-4 py-2 text-sm font-semibold text-ink shadow-lg">
          ✓ {toast}
        </div>
      )}

      {selected && (
        <ItemCustomizer
          key={selected.id}
          item={menu.items.find((i) => i.id === selected.id) ?? selected}
          menu={menu}
          maxSauces={shop.maxSauces}
          maxSpices={shop.maxSpices}
          canOrder={canOrder}
          onClose={() => setSelected(null)}
          onAdd={onAdd}
        />
      )}
      <CartSheet open={cartOpen} onClose={() => setCartOpen(false)} menu={menu} shop={shop} />
    </div>
  );
}

function MenuCard({ item, onSelect }: { item: MenuItem; onSelect: () => void }) {
  const outIngredients = item.ingredients.filter((i) => i.outOfOrder);
  return (
    <button
      onClick={onSelect}
      disabled={!item.orderable}
      className={`card group flex text-left transition sm:flex-col ${item.orderable ? "hover:border-gold/60" : "cursor-not-allowed opacity-60"}`}
    >
      <div className="relative h-32 w-32 shrink-0 overflow-hidden rounded-l-2xl bg-coal-2 sm:h-44 sm:w-full sm:rounded-l-none sm:rounded-t-2xl">
        <FoodImage src={item.imageUrl} alt={item.name} categoryId={item.categoryId} className="transition group-hover:scale-105" />
        {!item.orderable && (
          <span className="absolute inset-x-0 bottom-0 bg-bad/90 py-1 text-center text-xs font-bold uppercase tracking-wide text-white">
            {item.unavailableReason ?? "Unavailable"}
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-bold leading-tight">{item.name}</h3>
          <span className="shrink-0 font-bold text-gold">{formatZAR(item.priceCents)}</span>
        </div>
        <p className="mt-1 line-clamp-2 text-sm text-muted">{item.description}</p>
        {outIngredients.length > 0 && item.orderable && (
          <p className="mt-2 flex flex-wrap items-center gap-1 text-xs text-bad">
            <OutOfOrderBadge /> {outIngredients.map((i) => i.name).join(", ")}
          </p>
        )}
        {item.orderable && <span className="mt-auto pt-3 text-sm font-semibold text-gold-soft">Customise &amp; add +</span>}
      </div>
    </button>
  );
}
