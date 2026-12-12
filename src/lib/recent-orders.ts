/**
 * Orders placed (or opened) on this device, kept in localStorage so a customer who closes the
 * order page can get back to it from the menu or the Track page. Client-side only.
 */
const KEY = "dlk_recent_orders";
const MAX = 10;
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

export interface RecentOrder {
  code: string;
  at: number; // when first remembered (ms)
}

export function recentOrders(): RecentOrder[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    const cutoff = Date.now() - KEEP_MS;
    return raw
      .filter((o): o is RecentOrder => typeof o?.code === "string" && typeof o?.at === "number" && o.at > cutoff)
      .sort((a, b) => b.at - a.at)
      .slice(0, MAX);
  } catch {
    return [];
  }
}

export function rememberOrder(code: string) {
  try {
    const list = recentOrders();
    if (list.some((o) => o.code === code)) return;
    localStorage.setItem(KEY, JSON.stringify([{ code, at: Date.now() }, ...list].slice(0, MAX)));
  } catch {
    /* storage unavailable (private mode etc.) — nothing to do */
  }
}
