import { bool, nowIso } from "./client";
import { computeShopStatus } from "@/lib/hours";
import type { OperatingHours, OverrideMode, ShopInfo, ShopSettings } from "@/lib/types";

const DEFAULTS: ShopSettings = {
  overrideMode: "auto",
  busyMessage: "We're very busy right now — expect a longer wait.",
  acceptPreorders: true,
  deliveryEnabled: true,
  deliveryFeeCents: 0,
  maxSauces: 2,
  maxSpices: 2,
  onlinePaymentsEnabled: false,
  address: "6812 Molware Estate, Centurion",
  deliveryArea: "Molware Estate",
};

const OVERRIDE_MODES: OverrideMode[] = ["auto", "open", "closed", "busy"];

export async function loadSettingsAndHours(db: D1Database): Promise<{ settings: ShopSettings; hours: OperatingHours[] }> {
  const [s, h] = await db.batch([
    db.prepare("SELECT key, value FROM shop_settings"),
    db.prepare("SELECT day_of_week, open_time, close_time, is_closed FROM operating_hours ORDER BY day_of_week"),
  ]);
  const map = new Map((s.results as { key: string; value: string }[]).map((r) => [r.key, r.value]));
  const mode = map.get("override_mode") as OverrideMode | undefined;
  const int = (k: string, d: number) => {
    const n = Number(map.get(k));
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : d;
  };
  const settings: ShopSettings = {
    overrideMode: mode && OVERRIDE_MODES.includes(mode) ? mode : DEFAULTS.overrideMode,
    busyMessage: map.get("busy_message") ?? DEFAULTS.busyMessage,
    acceptPreorders: map.has("accept_preorders") ? bool(map.get("accept_preorders")) : DEFAULTS.acceptPreorders,
    deliveryEnabled: map.has("delivery_enabled") ? bool(map.get("delivery_enabled")) : DEFAULTS.deliveryEnabled,
    deliveryFeeCents: int("delivery_fee_cents", DEFAULTS.deliveryFeeCents),
    maxSauces: Math.max(1, int("max_sauces", DEFAULTS.maxSauces)),
    maxSpices: Math.max(1, int("max_spices", DEFAULTS.maxSpices)),
    onlinePaymentsEnabled: map.has("online_payments_enabled")
      ? bool(map.get("online_payments_enabled"))
      : DEFAULTS.onlinePaymentsEnabled,
    address: map.get("shop_address")?.trim() || DEFAULTS.address,
    deliveryArea: map.has("delivery_area") ? (map.get("delivery_area") ?? "").trim() : DEFAULTS.deliveryArea,
  };
  const hours = (h.results as { day_of_week: number; open_time: string; close_time: string; is_closed: number }[]).map(
    (r): OperatingHours => ({
      dayOfWeek: r.day_of_week,
      openTime: r.open_time,
      closeTime: r.close_time,
      isClosed: bool(r.is_closed),
    }),
  );
  return { settings, hours };
}

export async function loadShopInfo(db: D1Database, now = new Date()): Promise<ShopInfo & { settings: ShopSettings }> {
  const { settings, hours } = await loadSettingsAndHours(db);
  return {
    status: computeShopStatus(hours, settings, now),
    hours,
    deliveryEnabled: settings.deliveryEnabled,
    deliveryFeeCents: settings.deliveryFeeCents,
    maxSauces: settings.maxSauces,
    maxSpices: settings.maxSpices,
    onlinePaymentsEnabled: settings.onlinePaymentsEnabled,
    address: settings.address,
    deliveryArea: settings.deliveryArea,
    settings,
  };
}

export async function saveSettings(db: D1Database, patch: Partial<ShopSettings>, hours?: OperatingHours[]) {
  const ts = nowIso();
  const entries: [string, string][] = [];
  if (patch.overrideMode !== undefined) entries.push(["override_mode", patch.overrideMode]);
  if (patch.busyMessage !== undefined) entries.push(["busy_message", patch.busyMessage]);
  if (patch.acceptPreorders !== undefined) entries.push(["accept_preorders", patch.acceptPreorders ? "1" : "0"]);
  if (patch.deliveryEnabled !== undefined) entries.push(["delivery_enabled", patch.deliveryEnabled ? "1" : "0"]);
  if (patch.deliveryFeeCents !== undefined) entries.push(["delivery_fee_cents", String(patch.deliveryFeeCents)]);
  if (patch.maxSauces !== undefined) entries.push(["max_sauces", String(patch.maxSauces)]);
  if (patch.maxSpices !== undefined) entries.push(["max_spices", String(patch.maxSpices)]);
  if (patch.onlinePaymentsEnabled !== undefined)
    entries.push(["online_payments_enabled", patch.onlinePaymentsEnabled ? "1" : "0"]);

  if (patch.address !== undefined) entries.push(["shop_address", patch.address]);
  if (patch.deliveryArea !== undefined) entries.push(["delivery_area", patch.deliveryArea]);

  const stmts: D1PreparedStatement[] = entries.map(([k, v]) =>
    db
      .prepare(
        `INSERT INTO shop_settings (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      )
      .bind(k, v, ts),
  );
  for (const h of hours ?? []) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO operating_hours (day_of_week, open_time, close_time, is_closed) VALUES (?, ?, ?, ?)
           ON CONFLICT (day_of_week) DO UPDATE SET open_time = excluded.open_time,
             close_time = excluded.close_time, is_closed = excluded.is_closed`,
        )
        .bind(h.dayOfWeek, h.openTime, h.closeTime, h.isClosed ? 1 : 0),
    );
  }
  if (stmts.length > 0) await db.batch(stmts);
}
