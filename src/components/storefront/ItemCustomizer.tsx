"use client";

import { useMemo, useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { FoodImage } from "@/components/ui/FoodImage";
import { formatZAR } from "@/lib/money";
import { isSauceIngredient, MAX_LINE_QUANTITY, sauceRequired, saucesSelectable } from "@/lib/pricing";
import type { CartLineInput, Menu, MenuItem } from "@/lib/types";

export function OutOfOrderBadge({ scope }: { scope?: "global" | "item" | null }) {
  return (
    <span
      className="rounded-full bg-bad/15 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-bad"
      title={scope === "item" ? "Out of order for this item" : "Out of order"}
    >
      Out of order
    </span>
  );
}

export function ItemCustomizer({
  item,
  menu,
  maxSauces,
  maxSpices,
  canOrder,
  onClose,
  onAdd,
}: {
  item: MenuItem;
  menu: Menu;
  maxSauces: number;
  maxSpices: number;
  canOrder: boolean;
  onClose: () => void;
  onAdd: (line: CartLineInput) => void;
}) {
  const [removed, setRemoved] = useState<number[]>([]);
  const [sauceIds, setSauceIds] = useState<number[]>([]);
  const [spiceIds, setSpiceIds] = useState<number[]>([]);
  const [extraIds, setExtraIds] = useState<number[]>([]);
  const [notes, setNotes] = useState("");
  const [qty, setQty] = useState(1);

  const showSauces = saucesSelectable(item, removed);
  const needsSauce = sauceIds.length === 0 && sauceRequired(item, removed, menu);
  const extras = item.extrasEnabled ? menu.extras.filter((e) => e.isEnabled) : [];

  const unit = useMemo(
    () => item.priceCents + extras.filter((e) => extraIds.includes(e.id)).reduce((s, e) => s + e.priceCents, 0),
    [item.priceCents, extras, extraIds],
  );

  const toggle = (list: number[], id: number) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  const toggleSauce = (id: number) => {
    setSauceIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= maxSauces) return maxSauces === 1 ? [id] : prev;
      return [...prev, id];
    });
  };

  const toggleSpice = (id: number) => {
    setSpiceIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= maxSpices) return maxSpices === 1 ? [id] : prev;
      return [...prev, id];
    });
  };

  const submit = () => {
    onAdd({
      menuItemId: item.id,
      quantity: qty,
      removedIngredientIds: removed,
      sauceIds: showSauces ? sauceIds : [],
      spiceIds: item.spicesEnabled ? spiceIds : [],
      extraIds,
      notes: notes.trim() || undefined,
    });
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={item.name}
      footer={
        <div className="flex items-center gap-3">
          <div className="flex items-center rounded-xl border border-coal-3 bg-coal-2">
            <button className="px-3.5 py-2.5 text-lg" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Decrease quantity">
              −
            </button>
            <span className="w-8 text-center font-semibold" aria-live="polite">
              {qty}
            </span>
            <button
              className="px-3.5 py-2.5 text-lg"
              onClick={() => setQty((q) => Math.min(MAX_LINE_QUANTITY, q + 1))}
              aria-label="Increase quantity"
            >
              +
            </button>
          </div>
          <button className="btn-gold flex-1" disabled={!canOrder || !item.orderable || needsSauce} onClick={submit}>
            {needsSauce ? "Choose a sauce" : `Add to order · ${formatZAR(unit * qty)}`}
          </button>
        </div>
      }
    >
      <div className="-mx-5 -mt-4 mb-4 aspect-[16/9] overflow-hidden bg-coal-2">
        <FoodImage src={item.imageUrl} alt={item.name} categoryId={item.categoryId} />
      </div>
      <p className="text-muted">{item.description}</p>
      <p className="mt-1 text-lg font-bold text-gold">{formatZAR(item.priceCents)}</p>

      {item.ingredients.length > 0 && (
        <section className="mt-6">
          <h3 className="heading mb-1 text-sm text-gold-soft">What&apos;s inside</h3>
          <p className="mb-3 text-xs text-muted">Tap to leave something out.</p>
          <ul className="space-y-2">
            {item.ingredients.map((ing) => {
              const isRemoved = removed.includes(ing.id);
              const included = !ing.outOfOrder && !isRemoved;
              const locked = !ing.removable && !ing.outOfOrder;
              return (
                <li key={ing.id}>
                  <label
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 ${
                      ing.outOfOrder ? "border-coal-3 bg-coal-2/40 opacity-70" : "border-coal-3 bg-coal-2"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={included}
                        disabled={ing.outOfOrder || locked}
                        onChange={() => setRemoved((r) => toggle(r, ing.id))}
                      />
                      <span className={ing.outOfOrder || isRemoved ? "text-muted line-through" : ""}>{ing.name}</span>
                    </span>
                    {ing.outOfOrder ? (
                      <OutOfOrderBadge scope={ing.outOfOrderScope} />
                    ) : locked ? (
                      <span className="text-xs text-muted">Always included</span>
                    ) : isRemoved ? (
                      <span className="text-xs text-warn">No {ing.name.toLowerCase()}</span>
                    ) : null}
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {item.saucesEnabled && (
        <section className="mt-6">
          <h3 className="heading mb-1 text-sm text-gold-soft">Sauce</h3>
          {showSauces ? (
            <>
              <p className={`mb-3 text-xs ${needsSauce ? "text-warn" : "text-muted"}`}>
                {needsSauce ? "Pick a sauce" : "Choose"} — up to {maxSauces}.
              </p>
              <div className="flex flex-wrap gap-2">
                {menu.sauces.map((s) => {
                  const selected = sauceIds.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      disabled={!s.isAvailable}
                      onClick={() => toggleSauce(s.id)}
                      aria-pressed={selected}
                      className={`chip ${
                        !s.isAvailable
                          ? "cursor-not-allowed border-coal-3 text-muted line-through"
                          : selected
                            ? "border-gold bg-gold text-ink font-semibold"
                            : "border-coal-3 bg-coal-2 hover:border-gold/60"
                      }`}
                    >
                      {s.name}
                      {!s.isAvailable && <span className="ml-1 text-[10px] font-bold uppercase text-bad no-underline">Out</span>}
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">
              {item.ingredients.find((i) => isSauceIngredient(i.name))?.outOfOrder ? "Sauce is out of order right now." : "You removed the sauce."}
            </p>
          )}
        </section>
      )}

      {item.spicesEnabled && menu.spices.length > 0 && (
        <section className="mt-6">
          <h3 className="heading mb-1 text-sm text-gold-soft">Spice</h3>
          <p className="mb-3 text-xs text-muted">Optional — up to {maxSpices}.</p>
          <div className="flex flex-wrap gap-2">
            {menu.spices.map((s) => {
              const selected = spiceIds.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={!s.isAvailable}
                  onClick={() => toggleSpice(s.id)}
                  aria-pressed={selected}
                  className={`chip ${
                    !s.isAvailable
                      ? "cursor-not-allowed border-coal-3 text-muted line-through"
                      : selected
                        ? "border-gold bg-gold text-ink font-semibold"
                        : "border-coal-3 bg-coal-2 hover:border-gold/60"
                  }`}
                >
                  {s.name}
                  {!s.isAvailable && <span className="ml-1 text-[10px] font-bold uppercase text-bad no-underline">Out</span>}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {extras.length > 0 && (
        <section className="mt-6">
          <h3 className="heading mb-3 text-sm text-gold-soft">Add extras</h3>
          <ul className="space-y-2">
            {extras.map((e) => (
              <li key={e.id}>
                <label
                  className={`flex items-center justify-between gap-3 rounded-xl border border-coal-3 px-3 py-2.5 ${
                    e.isAvailable ? "bg-coal-2" : "bg-coal-2/40 opacity-70"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      disabled={!e.isAvailable}
                      checked={extraIds.includes(e.id)}
                      onChange={() => setExtraIds((x) => toggle(x, e.id))}
                    />
                    <span className={e.isAvailable ? "" : "text-muted line-through"}>{e.name}</span>
                  </span>
                  {e.isAvailable ? <span className="text-sm text-gold">+{formatZAR(e.priceCents)}</span> : <OutOfOrderBadge />}
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6 mb-2">
        <label className="label" htmlFor="kitchen-note">
          Note for the kitchen <span className="text-muted">(optional)</span>
        </label>
        <textarea
          id="kitchen-note"
          rows={2}
          maxLength={200}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. extra crispy chips, cut in half"
        />
      </section>
    </Sheet>
  );
}
