import type { CartLineInput, Fulfillment, Menu, MenuItem, PricedLine, Quote } from "./types";

// Pure pricing rules shared by the server (authoritative) and the browser (estimate only).
// The server always re-runs this against a fresh menu read from D1 before saving an
// order or starting a Paystack payment — client totals are never trusted.

export const MAX_LINE_QUANTITY = 20;
export const MAX_CART_LINES = 30;

export function isSauceIngredient(name: string): boolean {
  return name.trim().toLowerCase() === "sauce";
}

/**
 * A sauce choice is required when the item includes a "Sauce" ingredient that is still in the
 * order and at least one sauce is in stock. (Items with sauces enabled but no Sauce ingredient
 * treat the choice as optional.)
 */
export function sauceRequired(item: MenuItem, removedIngredientIds: number[], menu: Menu): boolean {
  if (!saucesSelectable(item, removedIngredientIds)) return false;
  if (!item.ingredients.some((i) => isSauceIngredient(i.name))) return false;
  return menu.sauces.some((s) => s.isAvailable);
}

/** Whether a customer can choose sauces for this item given what they removed. */
export function saucesSelectable(item: MenuItem, removedIngredientIds: number[]): boolean {
  if (!item.saucesEnabled) return false;
  const sauceIng = item.ingredients.find((i) => isSauceIngredient(i.name));
  if (!sauceIng) return true;
  return !sauceIng.outOfOrder && !removedIngredientIds.includes(sauceIng.id);
}

export type PriceResult = { ok: true; quote: Quote } | { ok: false; errors: string[] };

export function priceCart(
  menu: Menu,
  lines: CartLineInput[],
  opts: { fulfillment: Fulfillment; deliveryFeeCents: number; maxSauces: number; maxSpices: number },
): PriceResult {
  const errors: string[] = [];
  const priced: PricedLine[] = [];

  if (lines.length === 0) return { ok: false, errors: ["Your cart is empty."] };
  if (lines.length > MAX_CART_LINES) return { ok: false, errors: ["Too many items in one order."] };

  const items = new Map(menu.items.map((i) => [i.id, i]));
  const sauces = new Map(menu.sauces.map((s) => [s.id, s]));
  const spices = new Map(menu.spices.map((s) => [s.id, s]));
  const extras = new Map(menu.extras.map((e) => [e.id, e]));

  for (const line of lines) {
    const item = items.get(line.menuItemId);
    if (!item) {
      errors.push("An item in your cart is no longer on the menu.");
      continue;
    }
    if (!item.orderable) {
      errors.push(`${item.name} is currently unavailable${item.unavailableReason ? ` (${item.unavailableReason})` : ""}.`);
      continue;
    }
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > MAX_LINE_QUANTITY) {
      errors.push(`Quantity for ${item.name} must be between 1 and ${MAX_LINE_QUANTITY}.`);
      continue;
    }

    // Removed ingredients: must belong to the item and be removable.
    const removedIds = [...new Set(line.removedIngredientIds)];
    const removed: string[] = [];
    let lineOk = true;
    for (const id of removedIds) {
      const ing = item.ingredients.find((i) => i.id === id);
      if (!ing) {
        errors.push(`${item.name}: an ingredient you removed no longer applies — please re-add the item.`);
        lineOk = false;
        break;
      }
      if (ing.outOfOrder) continue; // already excluded below
      if (!ing.removable) {
        errors.push(`${item.name}: ${ing.name} can't be removed.`);
        lineOk = false;
        break;
      }
      removed.push(ing.name);
    }
    if (!lineOk) continue;

    // Out-of-order (removable) ingredients are left out automatically and flagged for the kitchen.
    const outOfOrder = item.ingredients.filter((i) => i.outOfOrder).map((i) => i.name);

    // Sauces
    const sauceIds = [...new Set(line.sauceIds)];
    const chosenSauces: string[] = [];
    if (sauceIds.length > 0) {
      if (!saucesSelectable(item, removedIds)) {
        errors.push(`${item.name}: sauces aren't available for this item as configured.`);
        continue;
      }
      if (sauceIds.length > opts.maxSauces) {
        errors.push(`${item.name}: choose at most ${opts.maxSauces} sauce${opts.maxSauces === 1 ? "" : "s"}.`);
        continue;
      }
      for (const id of sauceIds) {
        const sauce = sauces.get(id);
        if (!sauce) {
          errors.push(`${item.name}: a selected sauce is no longer offered.`);
          lineOk = false;
          break;
        }
        if (!sauce.isAvailable) {
          errors.push(`${sauce.name} sauce is out of order — please choose another.`);
          lineOk = false;
          break;
        }
        chosenSauces.push(sauce.name);
      }
      if (!lineOk) continue;
    } else if (sauceRequired(item, removedIds, menu)) {
      errors.push(`${item.name}: please choose a sauce (or remove Sauce).`);
      continue;
    }

    // Spices (free, optional)
    const spiceIds = [...new Set(line.spiceIds ?? [])];
    const chosenSpices: string[] = [];
    if (spiceIds.length > 0) {
      if (!item.spicesEnabled) {
        errors.push(`${item.name} doesn't take spices.`);
        continue;
      }
      if (spiceIds.length > opts.maxSpices) {
        errors.push(`${item.name}: choose at most ${opts.maxSpices} spice${opts.maxSpices === 1 ? "" : "s"}.`);
        continue;
      }
      for (const id of spiceIds) {
        const spice = spices.get(id);
        if (!spice) {
          errors.push(`${item.name}: a selected spice is no longer offered.`);
          lineOk = false;
          break;
        }
        if (!spice.isAvailable) {
          errors.push(`${spice.name} spice is out of order — please choose another.`);
          lineOk = false;
          break;
        }
        chosenSpices.push(spice.name);
      }
      if (!lineOk) continue;
    }

    // Paid extras
    const extraIds = [...new Set(line.extraIds)];
    const chosenExtras: { name: string; priceCents: number }[] = [];
    if (extraIds.length > 0 && !item.extrasEnabled) {
      errors.push(`${item.name} doesn't take add-ons.`);
      continue;
    }
    for (const id of extraIds) {
      const extra = extras.get(id);
      if (!extra) {
        errors.push(`${item.name}: a selected add-on is no longer offered.`);
        lineOk = false;
        break;
      }
      if (!extra.isAvailable) {
        errors.push(`${extra.name} is out of order — please remove it.`);
        lineOk = false;
        break;
      }
      chosenExtras.push({ name: extra.name, priceCents: extra.priceCents });
    }
    if (!lineOk) continue;

    const unit = item.priceCents + chosenExtras.reduce((sum, e) => sum + e.priceCents, 0);
    const notes = line.notes?.trim() ? line.notes.trim().slice(0, 200) : null;
    priced.push({
      menuItemId: item.id,
      name: item.name,
      quantity: line.quantity,
      unitPriceCents: unit,
      lineTotalCents: unit * line.quantity,
      sauces: chosenSauces,
      spices: chosenSpices,
      removed,
      outOfOrder,
      extras: chosenExtras,
      notes,
    });
  }

  if (errors.length > 0) return { ok: false, errors };

  const subtotalCents = priced.reduce((sum, l) => sum + l.lineTotalCents, 0);
  const deliveryFeeCents = opts.fulfillment === "delivery" ? opts.deliveryFeeCents : 0;
  return {
    ok: true,
    quote: { lines: priced, subtotalCents, deliveryFeeCents, totalCents: subtotalCents + deliveryFeeCents },
  };
}
