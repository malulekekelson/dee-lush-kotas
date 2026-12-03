"use client";

import { useCallback, useEffect, useState } from "react";
import { centsToRandsInput, formatZAR, randsToCents } from "@/lib/money";
import type { Menu } from "@/lib/types";
import { adminFetch, jsonBody } from "./api";
import { Toggle } from "./Toggle";

interface IngredientRow {
  id: number;
  name: string;
  isAvailable: boolean;
  usedBy: number;
}
type AdminMenu = Menu & { ingredients: IngredientRow[] };

export function StockManager() {
  const [data, setData] = useState<AdminMenu | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await adminFetch<AdminMenu>("/menu"));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  /** Runs a mutation, then reloads so the view matches D1 exactly. */
  async function mutate(key: string, path: string, method: string, body: unknown) {
    setPending(key);
    try {
      await adminFetch(path, { method, body: body === undefined ? undefined : jsonBody(body) });
      await load();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setPending(null);
    }
  }

  if (error) return <p className="text-bad">{error}</p>;
  if (!data) return <p className="text-muted">Loading…</p>;

  return (
    <div className="space-y-10">
      <div>
        <h1 className="heading text-2xl text-gold">Stock &amp; availability</h1>
        <p className="mt-1 text-sm text-muted">Changes go live on the storefront immediately. Out-of-order items can&apos;t be ordered.</p>
      </div>

      {/* Global ingredients */}
      <section>
        <h2 className="heading mb-1 text-lg text-cream">Ingredients — whole menu</h2>
        <p className="mb-3 text-sm text-muted">Turning one off marks it Out of Order on every item that uses it.</p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {data.ingredients.map((i) => (
            <div key={i.id} className="card flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="font-semibold">{i.name}</p>
                <p className="text-xs text-muted">Used on {i.usedBy} item{i.usedBy === 1 ? "" : "s"}</p>
              </div>
              <Toggle
                label={`${i.name} availability`}
                checked={i.isAvailable}
                disabled={pending === `ing-${i.id}`}
                onChange={(v) => mutate(`ing-${i.id}`, `/ingredients/${i.id}`, "PATCH", { isAvailable: v })}
              />
            </div>
          ))}
        </div>
        <AddByName placeholder="New ingredient" onAdd={(name) => mutate("ing-new", "/ingredients", "POST", { name })} />
      </section>

      {/* Per-item */}
      <section>
        <h2 className="heading mb-1 text-lg text-cream">Per menu item</h2>
        <p className="mb-3 text-sm text-muted">
          Tap an ingredient to mark it Out of Order on <em>that item only</em> (e.g. Cheese on Cheesy Russian Kota). Core ingredients that
          can&apos;t be removed make the whole item unavailable while out.
        </p>
        <div className="grid gap-3 lg:grid-cols-2">
          {data.items.map((item) => (
            <div key={item.id} className={`card p-4 ${item.orderable ? "" : "border-bad/40"}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{item.name}</p>
                  <p className="text-xs text-muted">
                    {formatZAR(item.priceCents)}
                    {!item.orderable && <span className="ml-2 font-semibold text-bad">Not orderable — {item.unavailableReason}</span>}
                  </p>
                </div>
                <Toggle
                  label={`${item.name} availability`}
                  checked={item.isAvailable}
                  onLabel="Available"
                  offLabel="Sold out"
                  disabled={pending === `item-${item.id}`}
                  onChange={(v) => mutate(`item-${item.id}`, `/menu/${item.id}`, "PATCH", { isAvailable: v })}
                />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {item.ingredients.map((ing) => {
                  const globalOut = ing.outOfOrderScope === "global";
                  const itemOut = ing.outOfOrderScope === "item";
                  return (
                    <button
                      key={ing.id}
                      disabled={globalOut || pending === `mi-${item.id}-${ing.id}`}
                      title={globalOut ? "Out of order across the whole menu — change it above" : itemOut ? "Tap to mark back in stock" : "Tap to mark out of order on this item"}
                      onClick={() => mutate(`mi-${item.id}-${ing.id}`, `/menu/${item.id}/ingredients/${ing.id}`, "PATCH", { isOutOfOrder: !itemOut })}
                      className={`chip ${
                        ing.outOfOrder ? "border-bad/50 bg-bad/15 text-bad line-through" : "border-coal-3 bg-coal-2 hover:border-gold/60"
                      } ${globalOut ? "cursor-not-allowed" : ""}`}
                    >
                      {ing.name}
                      {!ing.removable && <span className="text-[10px] text-muted no-underline">core</span>}
                      {globalOut && <span className="text-[10px] no-underline">(all)</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      <OptionList
        title="Sauces"
        noun="sauce"
        path="/sauces"
        options={data.sauces}
        pending={pending}
        mutate={mutate}
      />

      <OptionList
        title="Spices"
        noun="spice"
        path="/spices"
        help="Free, optional sprinkles on items with spices switched on (Menu tab)."
        options={data.spices}
        pending={pending}
        mutate={mutate}
      />

      {/* Extras */}
      <section>
        <h2 className="heading mb-1 text-lg text-cream">Paid add-ons</h2>
        <p className="mb-3 text-sm text-muted">Offered on items with “extras” switched on. Linked to an ingredient, an add-on goes out of order with it.</p>
        <div className="space-y-2">
          {data.extras.map((e) => (
            <ExtraRow
              key={e.id}
              extra={e}
              ingredients={data.ingredients}
              busy={pending === `extra-${e.id}`}
              onPatch={(patch) => mutate(`extra-${e.id}`, `/extras/${e.id}`, "PATCH", patch)}
            />
          ))}
        </div>
        <NewExtra ingredients={data.ingredients} onAdd={(body) => mutate("extra-new", "/extras", "POST", body)} />
      </section>
    </div>
  );
}

function OptionList({
  title,
  noun,
  path,
  help,
  options,
  pending,
  mutate,
}: {
  title: string;
  noun: string;
  path: string;
  help?: string;
  options: { id: number; name: string; isAvailable: boolean }[];
  pending: string | null;
  mutate: (key: string, path: string, method: string, body: unknown) => Promise<void>;
}) {
  return (
    <section>
      <h2 className="heading mb-1 text-lg text-cream">{title}</h2>
      {help && <p className="mb-3 text-sm text-muted">{help}</p>}
      <div className={`grid gap-2 sm:grid-cols-2 lg:grid-cols-3 ${help ? "" : "mt-2"}`}>
        {options.map((o) => (
          <div key={o.id} className="card flex items-center justify-between gap-3 px-4 py-3">
            <p className="min-w-0 truncate font-semibold">{o.name}</p>
            <div className="flex items-center gap-2">
              <Toggle
                label={`${o.name} availability`}
                checked={o.isAvailable}
                disabled={pending === `${noun}-${o.id}`}
                onChange={(v) => mutate(`${noun}-${o.id}`, `${path}/${o.id}`, "PATCH", { isAvailable: v })}
              />
              <button
                type="button"
                aria-label={`Delete ${o.name}`}
                title={`Delete ${noun}`}
                className="rounded-lg px-2 py-1 text-muted hover:bg-bad/10 hover:text-bad"
                disabled={pending === `${noun}-${o.id}`}
                onClick={() => confirm(`Delete ${o.name}? Past orders keep it.`) && mutate(`${noun}-${o.id}`, `${path}/${o.id}`, "DELETE", undefined)}
              >
                ✕
              </button>
            </div>
          </div>
        ))}
      </div>
      <AddByName placeholder={`New ${noun}`} onAdd={(name) => mutate(`${noun}-new`, path, "POST", { name })} />
    </section>
  );
}

function AddByName({ placeholder, onAdd }: { placeholder: string; onAdd: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <form
      className="mt-3 flex max-w-sm gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onAdd(name.trim());
        setName("");
      }}
    >
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder={placeholder} maxLength={60} />
      <button className="btn-ghost shrink-0">Add</button>
    </form>
  );
}

function ExtraRow({
  extra,
  ingredients,
  busy,
  onPatch,
}: {
  extra: Menu["extras"][number];
  ingredients: IngredientRow[];
  busy: boolean;
  onPatch: (patch: Record<string, unknown>) => void;
}) {
  const [price, setPrice] = useState(centsToRandsInput(extra.priceCents));
  useEffect(() => setPrice(centsToRandsInput(extra.priceCents)), [extra.priceCents]);
  const linked = ingredients.find((i) => i.id === extra.ingredientId);
  return (
    <div className="card flex flex-wrap items-center gap-3 px-4 py-3">
      <div className="min-w-40 flex-1">
        <p className="font-semibold">{extra.name}</p>
        <p className="text-xs text-muted">
          {linked ? `Linked to ${linked.name}${linked.isAvailable ? "" : " (out of order)"}` : "Not linked"}
          {extra.isEnabled && !extra.isAvailable && <span className="ml-1 text-bad">— unavailable</span>}
        </p>
      </div>
      <form
        className="flex items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          const cents = randsToCents(price);
          if (cents === null) return alert("Enter a price like 5 or 5.50");
          onPatch({ priceCents: cents });
        }}
      >
        <span className="text-muted">R</span>
        <input className="w-20 py-1.5" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} aria-label={`${extra.name} price`} />
        <button className="btn-ghost px-3 py-1.5 text-sm" disabled={busy || randsToCents(price) === extra.priceCents}>
          Save
        </button>
      </form>
      <Toggle label={`${extra.name} availability`} checked={extra.isEnabled} disabled={busy} onLabel="Offered" offLabel="Off" onChange={(v) => onPatch({ isEnabled: v })} />
    </div>
  );
}

function NewExtra({ ingredients, onAdd }: { ingredients: IngredientRow[]; onAdd: (body: { name: string; priceCents: number; ingredientId: number | null }) => void }) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [ing, setIng] = useState("");
  return (
    <form
      className="mt-3 flex flex-wrap gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const cents = randsToCents(price);
        if (!name.trim() || cents === null) return alert("Enter a name and a price.");
        onAdd({ name: name.trim(), priceCents: cents, ingredientId: ing ? Number(ing) : null });
        setName("");
        setPrice("");
        setIng("");
      }}
    >
      <input className="max-w-56" placeholder="New add-on, e.g. Extra Russian" value={name} onChange={(e) => setName(e.target.value)} />
      <input className="w-24" placeholder="Price R" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
      <select className="w-auto" value={ing} onChange={(e) => setIng(e.target.value)}>
        <option value="">No ingredient link</option>
        {ingredients.map((i) => (
          <option key={i.id} value={i.id}>
            {i.name}
          </option>
        ))}
      </select>
      <button className="btn-ghost">Add add-on</button>
    </form>
  );
}
