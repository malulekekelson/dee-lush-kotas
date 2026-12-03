"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { MAX_LINE_QUANTITY } from "@/lib/pricing";
import type { CartLineInput } from "@/lib/types";

export type CartLine = CartLineInput & { key: string };

const STORAGE_KEY = "dlk-cart-v1";

function lineKey(l: CartLineInput): string {
  const sort = (a: number[]) => [...a].sort((x, y) => x - y).join(",");
  return [l.menuItemId, sort(l.sauceIds), sort(l.spiceIds ?? []), sort(l.removedIngredientIds), sort(l.extraIds), (l.notes ?? "").trim()].join("|");
}

interface CartApi {
  lines: CartLine[];
  count: number;
  add: (line: CartLineInput) => void;
  setQuantity: (key: string, quantity: number) => void;
  remove: (key: string) => void;
  clear: () => void;
}

const CartContext = createContext<CartApi | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CartLine[];
        if (Array.isArray(parsed)) {
          // Carts saved before spices existed have no spiceIds.
          setLines(parsed.filter((l) => l && typeof l.menuItemId === "number").map((l) => ({ ...l, spiceIds: l.spiceIds ?? [] })));
        }
      }
    } catch {
      /* corrupt storage — start empty */
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
  }, [lines, loaded]);

  const add = useCallback((line: CartLineInput) => {
    const key = lineKey(line);
    setLines((prev) => {
      const existing = prev.find((l) => l.key === key);
      if (existing) {
        return prev.map((l) => (l.key === key ? { ...l, quantity: Math.min(MAX_LINE_QUANTITY, l.quantity + line.quantity) } : l));
      }
      return [...prev, { ...line, key }];
    });
  }, []);

  const setQuantity = useCallback((key: string, quantity: number) => {
    setLines((prev) =>
      quantity <= 0
        ? prev.filter((l) => l.key !== key)
        : prev.map((l) => (l.key === key ? { ...l, quantity: Math.min(MAX_LINE_QUANTITY, quantity) } : l)),
    );
  }, []);

  const remove = useCallback((key: string) => setLines((prev) => prev.filter((l) => l.key !== key)), []);
  const clear = useCallback(() => setLines([]), []);

  const value = useMemo<CartApi>(
    () => ({ lines, count: lines.reduce((n, l) => n + l.quantity, 0), add, setQuantity, remove, clear }),
    [lines, add, setQuantity, remove, clear],
  );
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartApi {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}

/** Strips the client-only key before sending lines to the API. */
export const toInput = ({ key: _key, ...rest }: CartLine): CartLineInput => rest;
