"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FoodImage } from "@/components/ui/FoodImage";
import { formatZAR } from "@/lib/money";
import type { Menu } from "@/lib/types";
import { adminFetch } from "./api";

export function MenuList({ base }: { base: string }) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminFetch<Menu>("/menu").then(setMenu, (e: Error) => setError(e.message));
  }, []);

  if (error) return <p className="text-bad">{error}</p>;
  if (!menu) return <p className="text-muted">Loading…</p>;

  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-3">
        <h1 className="heading text-2xl text-gold">Menu items</h1>
        <Link href={`${base}/menu/new`} className="btn-gold">
          + New item
        </Link>
      </div>
      {menu.categories.map((c) => {
        const items = menu.items.filter((i) => i.categoryId === c.id);
        if (items.length === 0) return null;
        return (
          <section key={c.id} className="mb-8">
            <h2 className="heading mb-3 text-lg text-cream">{c.name}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <Link key={item.id} href={`${base}/menu/${item.id}`} className="card flex overflow-hidden hover:border-gold/60">
                  <div className="h-24 w-24 shrink-0 bg-coal-2">
                    <FoodImage src={item.imageUrl} alt={item.name} categoryId={item.categoryId} />
                  </div>
                  <div className="min-w-0 p-3">
                    <p className="truncate font-semibold">{item.name}</p>
                    <p className="text-gold">{formatZAR(item.priceCents)}</p>
                    <p className={`text-xs ${item.orderable ? "text-muted" : "text-bad"}`}>
                      {item.orderable ? `${item.ingredients.length} ingredients` : item.unavailableReason}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
