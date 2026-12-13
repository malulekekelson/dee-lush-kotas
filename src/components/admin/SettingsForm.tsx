"use client";

import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DAY_NAMES } from "@/lib/hours";
import { centsToRandsInput, randsToCents } from "@/lib/money";
import type { OperatingHours, OverrideMode, ShopSettings, ShopStatus } from "@/lib/types";
import { adminFetch, jsonBody } from "./api";

interface SettingsResponse {
  settings: ShopSettings;
  hours: OperatingHours[];
  status: ShopStatus;
}

const MODES: { value: OverrideMode; label: string; help: string }[] = [
  { value: "auto", label: "Auto", help: "Follow operating hours" },
  { value: "open", label: "Open", help: "Force open now" },
  { value: "busy", label: "Busy", help: "Open, warn of delays" },
  { value: "closed", label: "Closed", help: "Stop all orders" },
];

export function SettingsForm() {
  const [data, setData] = useState<SettingsResponse | null>(null);
  const [hours, setHours] = useState<OperatingHours[]>([]);
  const [busyMessage, setBusyMessage] = useState("");
  const [fee, setFee] = useState("0");
  const [address, setAddress] = useState("");
  const [deliveryArea, setDeliveryArea] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const apply = (r: SettingsResponse) => {
    setData(r);
    setHours(r.hours);
    setBusyMessage(r.settings.busyMessage);
    setFee(centsToRandsInput(r.settings.deliveryFeeCents));
    setAddress(r.settings.address);
    setDeliveryArea(r.settings.deliveryArea);
  };

  useEffect(() => {
    adminFetch<SettingsResponse>("/settings").then(apply, (e: Error) => setMsg({ ok: false, text: e.message }));
  }, []);

  async function put(body: Record<string, unknown>, okText = "Saved.") {
    setSaving(true);
    setMsg(null);
    try {
      apply(await adminFetch<SettingsResponse>("/settings", { method: "PUT", body: jsonBody(body) }));
      setMsg({ ok: true, text: okText });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  }

  if (!data) return <p className={msg?.ok === false ? "text-bad" : "text-muted"}>{msg?.text ?? "Loading…"}</p>;
  const s = data.settings;
  const display = [1, 2, 3, 4, 5, 6, 0];

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="heading text-2xl text-gold">Shop</h1>
        <StatusBadge status={data.status} />
        <span className="text-sm text-muted">{data.status.detail}</span>
      </div>
      {msg && <p className={`text-sm ${msg.ok ? "text-ok" : "text-bad"}`}>{msg.text}</p>}

      <section className="card p-4">
        <h2 className="heading mb-3 text-lg text-cream">Open / closed override</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {MODES.map((m) => (
            <button
              key={m.value}
              disabled={saving}
              onClick={() => put({ overrideMode: m.value }, `Shop set to ${m.label}.`)}
              className={`rounded-xl border p-3 text-left transition ${s.overrideMode === m.value ? "border-gold bg-gold/15" : "border-coal-3 bg-coal-2 hover:border-gold/50"}`}
            >
              <span className="block font-bold">{m.label}</span>
              <span className="text-xs text-muted">{m.help}</span>
            </button>
          ))}
        </div>
        <div className="mt-4">
          <label className="label" htmlFor="busy-msg">Busy message</label>
          <div className="flex gap-2">
            <input id="busy-msg" value={busyMessage} maxLength={160} onChange={(e) => setBusyMessage(e.target.value)} />
            <button className="btn-ghost shrink-0" disabled={saving || busyMessage === s.busyMessage} onClick={() => put({ busyMessage })}>
              Save
            </button>
          </div>
        </div>
      </section>

      <section className="card space-y-4 p-4">
        <div>
          <h2 className="heading text-lg text-cream">Where we are</h2>
          <p className="text-sm text-muted">Shown to customers on the menu, at checkout and on their order page.</p>
        </div>
        <div>
          <label className="label" htmlFor="shop-address">Shop address (for collection)</label>
          <div className="flex gap-2">
            <input id="shop-address" value={address} maxLength={120} onChange={(e) => setAddress(e.target.value)} />
            <button
              className="btn-ghost shrink-0"
              disabled={saving || !address.trim() || address.trim() === s.address}
              onClick={() => put({ address }, "Address updated — customers see it now.")}
            >
              Save
            </button>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="delivery-area">Delivery area</label>
          <div className="flex gap-2">
            <input
              id="delivery-area"
              value={deliveryArea}
              maxLength={60}
              placeholder="e.g. Molware Estate — leave empty for any address"
              onChange={(e) => setDeliveryArea(e.target.value)}
            />
            <button className="btn-ghost shrink-0" disabled={saving || deliveryArea.trim() === s.deliveryArea} onClick={() => put({ deliveryArea }, "Delivery area updated.")}>
              Save
            </button>
          </div>
          <p className="mt-1 text-xs text-muted">Customers see &ldquo;{s.deliveryArea ? `${s.deliveryArea} only` : "To your door"}&rdquo; when choosing delivery.</p>
        </div>
      </section>

      <section className="card space-y-4 p-4">
        <h2 className="heading text-lg text-cream">Ordering</h2>
        <label className="flex items-center gap-3">
          <input type="checkbox" checked={s.acceptPreorders} disabled={saving} onChange={(e) => put({ acceptPreorders: e.target.checked })} />
          <span>
            Accept pre-orders outside operating hours <span className="block text-xs text-muted">Only applies in Auto mode.</span>
          </span>
        </label>
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={s.onlinePaymentsEnabled}
            disabled={saving}
            onChange={(e) =>
              put({ onlinePaymentsEnabled: e.target.checked }, e.target.checked ? "Online payments switched on." : "Online payments switched off — cash only.")
            }
          />
          <span>
            Accept online payments
            <span className="block text-xs text-muted">
              Off = Cash in Person only; customers see &ldquo;online payment coming back soon&rdquo;. Only switch on once a payment
              provider is set up.
            </span>
          </span>
        </label>
        <label className="flex items-center gap-3">
          <input type="checkbox" checked={s.deliveryEnabled} disabled={saving} onChange={(e) => put({ deliveryEnabled: e.target.checked })} />
          <span>Offer delivery{s.deliveryArea ? ` inside ${s.deliveryArea}` : ""}</span>
        </label>
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="label" htmlFor="fee">Delivery fee (R)</label>
            <div className="flex gap-2">
              <input id="fee" className="w-24" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} />
              <button
                className="btn-ghost"
                disabled={saving || randsToCents(fee) === s.deliveryFeeCents}
                onClick={() => {
                  const c = randsToCents(fee);
                  if (c === null) return setMsg({ ok: false, text: "Enter a fee like 10 or 0." });
                  put({ deliveryFeeCents: c });
                }}
              >
                Save
              </button>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="max-sauces">Max sauces per item</label>
            <select id="max-sauces" className="w-24" value={s.maxSauces} disabled={saving} onChange={(e) => put({ maxSauces: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="max-spices">Max spices per item</label>
            <select id="max-spices" className="w-24" value={s.maxSpices} disabled={saving} onChange={(e) => put({ maxSpices: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <section className="card p-4">
        <h2 className="heading mb-1 text-lg text-cream">Operating hours</h2>
        <p className="mb-3 text-sm text-muted">South African time (SAST). Used by Auto mode and the storefront badge.</p>
        <div className="space-y-2">
          {display.map((d) => {
            const h = hours.find((x) => x.dayOfWeek === d) ?? { dayOfWeek: d, openTime: "09:00", closeTime: "17:00", isClosed: true };
            const update = (patch: Partial<OperatingHours>) =>
              setHours((prev) => [...prev.filter((x) => x.dayOfWeek !== d), { ...h, ...patch }].sort((a, b) => a.dayOfWeek - b.dayOfWeek));
            return (
              <div key={d} className="flex flex-wrap items-center gap-3">
                <span className="w-24 font-medium">{DAY_NAMES[d]}</span>
                <input type="time" className="w-32 py-1.5" value={h.openTime} disabled={h.isClosed} onChange={(e) => update({ openTime: e.target.value })} />
                <span className="text-muted">–</span>
                <input type="time" className="w-32 py-1.5" value={h.closeTime} disabled={h.isClosed} onChange={(e) => update({ closeTime: e.target.value })} />
                <label className="flex items-center gap-2 text-sm text-muted">
                  <input type="checkbox" checked={h.isClosed} onChange={(e) => update({ isClosed: e.target.checked })} /> Closed all day
                </label>
              </div>
            );
          })}
        </div>
        <button className="btn-gold mt-4" disabled={saving} onClick={() => put({ hours }, "Hours saved.")}>
          Save hours
        </button>
      </section>
    </div>
  );
}
