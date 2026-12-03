import { bool, nowIso } from "./client";
import { mediaUrl } from "@/lib/media";
import type { Category, Extra, Menu, MenuIngredient, MenuItem, Sauce, Spice } from "@/lib/types";

interface ItemRow {
  id: number;
  slug: string;
  name: string;
  category_id: string;
  description: string;
  price_cents: number;
  image_key: string | null;
  sauces_enabled: number;
  spices_enabled: number;
  extras_enabled: number;
  is_available: number;
  sort_order: number;
}

interface ItemIngredientRow {
  menu_item_id: number;
  ingredient_id: number;
  name: string;
  is_removable: number;
  is_out_of_order: number;
  global_available: number;
}

/** Loads the full menu with availability resolved. One D1 round trip (batched). */
export async function loadMenu(db: D1Database, mediaBaseUrl?: string): Promise<Menu> {
  const [cats, items, ings, sauces, spices, extras] = await db.batch([
    db.prepare("SELECT id, name, sort_order FROM categories ORDER BY sort_order, name"),
    db.prepare(
      `SELECT m.id, m.slug, m.name, m.category_id, m.description, m.price_cents, m.image_key,
              m.sauces_enabled, m.spices_enabled, m.extras_enabled, m.is_available, m.sort_order
         FROM menu_items m
         JOIN categories c ON c.id = m.category_id
        ORDER BY c.sort_order, m.sort_order, m.name`,
    ),
    db.prepare(
      `SELECT mi.menu_item_id, mi.ingredient_id, i.name, mi.is_removable, mi.is_out_of_order,
              i.is_available AS global_available
         FROM menu_item_ingredients mi
         JOIN ingredients i ON i.id = mi.ingredient_id
        ORDER BY mi.menu_item_id, mi.sort_order, i.name`,
    ),
    db.prepare("SELECT id, name, is_available FROM sauces ORDER BY sort_order, name"),
    db.prepare("SELECT id, name, is_available FROM spices ORDER BY sort_order, name"),
    db.prepare(
      `SELECT e.id, e.name, e.price_cents, e.ingredient_id, e.is_available,
              COALESCE(i.is_available, 1) AS ingredient_available
         FROM extras e
         LEFT JOIN ingredients i ON i.id = e.ingredient_id
        ORDER BY e.sort_order, e.name`,
    ),
  ]);

  const ingredientsByItem = new Map<number, MenuIngredient[]>();
  for (const r of ings.results as unknown as ItemIngredientRow[]) {
    const globalOut = !bool(r.global_available);
    const itemOut = bool(r.is_out_of_order);
    const list = ingredientsByItem.get(r.menu_item_id) ?? [];
    list.push({
      id: r.ingredient_id,
      name: r.name,
      removable: bool(r.is_removable),
      outOfOrder: globalOut || itemOut,
      outOfOrderScope: globalOut ? "global" : itemOut ? "item" : null,
    });
    ingredientsByItem.set(r.menu_item_id, list);
  }

  const menuItems: MenuItem[] = (items.results as unknown as ItemRow[]).map((r) => {
    const ingredients = ingredientsByItem.get(r.id) ?? [];
    const blocking = ingredients.filter((i) => i.outOfOrder && !i.removable);
    const isAvailable = bool(r.is_available);
    let unavailableReason: string | null = null;
    if (!isAvailable) unavailableReason = "Sold out";
    else if (blocking.length > 0) unavailableReason = `${blocking.map((b) => b.name).join(", ")} out of order`;
    return {
      id: r.id,
      slug: r.slug,
      name: r.name,
      categoryId: r.category_id,
      description: r.description,
      priceCents: r.price_cents,
      imageKey: r.image_key,
      imageUrl: mediaUrl(r.image_key, mediaBaseUrl),
      saucesEnabled: bool(r.sauces_enabled),
      spicesEnabled: bool(r.spices_enabled),
      extrasEnabled: bool(r.extras_enabled),
      isAvailable,
      orderable: unavailableReason === null,
      unavailableReason,
      sortOrder: r.sort_order,
      ingredients,
    };
  });

  return {
    categories: (cats.results as { id: string; name: string; sort_order: number }[]).map(
      (c): Category => ({ id: c.id, name: c.name, sortOrder: c.sort_order }),
    ),
    items: menuItems,
    sauces: (sauces.results as { id: number; name: string; is_available: number }[]).map(
      (s): Sauce => ({ id: s.id, name: s.name, isAvailable: bool(s.is_available) }),
    ),
    spices: (spices.results as { id: number; name: string; is_available: number }[]).map(
      (s): Spice => ({ id: s.id, name: s.name, isAvailable: bool(s.is_available) }),
    ),
    extras: (
      extras.results as {
        id: number;
        name: string;
        price_cents: number;
        ingredient_id: number | null;
        is_available: number;
        ingredient_available: number;
      }[]
    ).map(
      (e): Extra => ({
        id: e.id,
        name: e.name,
        priceCents: e.price_cents,
        ingredientId: e.ingredient_id,
        isEnabled: bool(e.is_available),
        isAvailable: bool(e.is_available) && bool(e.ingredient_available),
      }),
    ),
  };
}

export interface IngredientRow {
  id: number;
  name: string;
  isAvailable: boolean;
  usedBy: number;
}

export async function listIngredients(db: D1Database): Promise<IngredientRow[]> {
  const { results } = await db
    .prepare(
      `SELECT i.id, i.name, i.is_available,
              (SELECT COUNT(*) FROM menu_item_ingredients mi WHERE mi.ingredient_id = i.id) AS used_by
         FROM ingredients i
        ORDER BY i.name`,
    )
    .all<{ id: number; name: string; is_available: number; used_by: number }>();
  return results.map((r) => ({ id: r.id, name: r.name, isAvailable: bool(r.is_available), usedBy: r.used_by }));
}

// ---------------------------------------------------------------------------
// Availability toggles ("Out of Order")
// ---------------------------------------------------------------------------

export async function setItemAvailability(db: D1Database, itemId: number, available: boolean) {
  const r = await db
    .prepare("UPDATE menu_items SET is_available = ?, updated_at = ? WHERE id = ?")
    .bind(available ? 1 : 0, nowIso(), itemId)
    .run();
  return r.meta.changes > 0;
}

export async function setItemIngredientOutOfOrder(db: D1Database, itemId: number, ingredientId: number, outOfOrder: boolean) {
  const r = await db
    .prepare("UPDATE menu_item_ingredients SET is_out_of_order = ? WHERE menu_item_id = ? AND ingredient_id = ?")
    .bind(outOfOrder ? 1 : 0, itemId, ingredientId)
    .run();
  return r.meta.changes > 0;
}

export async function setIngredientAvailability(db: D1Database, ingredientId: number, available: boolean) {
  const r = await db
    .prepare("UPDATE ingredients SET is_available = ?, updated_at = ? WHERE id = ?")
    .bind(available ? 1 : 0, nowIso(), ingredientId)
    .run();
  return r.meta.changes > 0;
}

export async function ensureIngredient(db: D1Database, name: string): Promise<number> {
  const clean = name.trim();
  await db.prepare("INSERT OR IGNORE INTO ingredients (name) VALUES (?)").bind(clean).run();
  const row = await db.prepare("SELECT id FROM ingredients WHERE name = ?").bind(clean).first<{ id: number }>();
  if (!row) throw new Error(`Could not create ingredient ${clean}`);
  return row.id;
}

export async function setSauceAvailability(db: D1Database, sauceId: number, available: boolean) {
  const r = await db.prepare("UPDATE sauces SET is_available = ? WHERE id = ?").bind(available ? 1 : 0, sauceId).run();
  return r.meta.changes > 0;
}

export async function createSauce(db: D1Database, name: string) {
  await db
    .prepare("INSERT INTO sauces (name, sort_order) VALUES (?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM sauces))")
    .bind(name.trim())
    .run();
}

export async function deleteSauce(db: D1Database, sauceId: number) {
  const r = await db.prepare("DELETE FROM sauces WHERE id = ?").bind(sauceId).run();
  return r.meta.changes > 0;
}

export async function setSpiceAvailability(db: D1Database, spiceId: number, available: boolean) {
  const r = await db.prepare("UPDATE spices SET is_available = ? WHERE id = ?").bind(available ? 1 : 0, spiceId).run();
  return r.meta.changes > 0;
}

export async function createSpice(db: D1Database, name: string) {
  await db
    .prepare("INSERT INTO spices (name, sort_order) VALUES (?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM spices))")
    .bind(name.trim())
    .run();
}

/** Past orders keep spice names as text, so deleting a spice never breaks order history. */
export async function deleteSpice(db: D1Database, spiceId: number) {
  const r = await db.prepare("DELETE FROM spices WHERE id = ?").bind(spiceId).run();
  return r.meta.changes > 0;
}

export async function updateExtra(
  db: D1Database,
  extraId: number,
  patch: { name?: string; priceCents?: number; isEnabled?: boolean; ingredientId?: number | null },
) {
  const sets: string[] = [];
  const values: (string | number | null)[] = [];
  if (patch.name !== undefined) (sets.push("name = ?"), values.push(patch.name.trim()));
  if (patch.priceCents !== undefined) (sets.push("price_cents = ?"), values.push(patch.priceCents));
  if (patch.isEnabled !== undefined) (sets.push("is_available = ?"), values.push(patch.isEnabled ? 1 : 0));
  if (patch.ingredientId !== undefined) (sets.push("ingredient_id = ?"), values.push(patch.ingredientId));
  if (sets.length === 0) return false;
  const r = await db
    .prepare(`UPDATE extras SET ${sets.join(", ")} WHERE id = ?`)
    .bind(...values, extraId)
    .run();
  return r.meta.changes > 0;
}

export async function createExtra(db: D1Database, input: { name: string; priceCents: number; ingredientId: number | null }) {
  await db
    .prepare(
      `INSERT INTO extras (name, price_cents, ingredient_id, sort_order)
       VALUES (?, ?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM extras))`,
    )
    .bind(input.name.trim(), input.priceCents, input.ingredientId)
    .run();
}

// ---------------------------------------------------------------------------
// Create / edit menu items
// ---------------------------------------------------------------------------

export interface MenuItemWrite {
  name: string;
  categoryId: string;
  categoryName?: string;
  description: string;
  priceCents: number;
  saucesEnabled: boolean;
  spicesEnabled: boolean;
  extrasEnabled: boolean;
  isAvailable: boolean;
  sortOrder: number;
  ingredients: { name: string; removable: boolean }[];
}

function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "item"
  );
}

async function uniqueSlug(db: D1Database, name: string, excludeId?: number): Promise<string> {
  const base = slugify(name);
  for (let n = 0; n < 50; n++) {
    const candidate = n === 0 ? base : `${base}-${n + 1}`;
    const row = await db
      .prepare("SELECT id FROM menu_items WHERE slug = ? AND id IS NOT ?")
      .bind(candidate, excludeId ?? null)
      .first();
    if (!row) return candidate;
  }
  return `${base}-${crypto.randomUUID().slice(0, 8)}`;
}

async function ensureCategory(db: D1Database, id: string, name?: string) {
  await db
    .prepare(
      `INSERT OR IGNORE INTO categories (id, name, sort_order)
       VALUES (?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM categories))`,
    )
    .bind(id, name?.trim() || id)
    .run();
}

/** Creates (itemId undefined) or updates a menu item and replaces its ingredient list. Returns the id. */
export async function saveMenuItem(db: D1Database, input: MenuItemWrite, itemId?: number): Promise<number> {
  await ensureCategory(db, input.categoryId, input.categoryName);

  // Resolve ingredient names -> ids (creating new global ingredients as needed), dedupe.
  const seen = new Set<number>();
  const resolved: { id: number; removable: boolean; pos: number }[] = [];
  for (const [pos, ing] of input.ingredients.entries()) {
    const id = await ensureIngredient(db, ing.name);
    if (seen.has(id)) continue;
    seen.add(id);
    resolved.push({ id, removable: ing.removable, pos: pos + 1 });
  }

  const ts = nowIso();
  let id = itemId;
  if (id === undefined) {
    const slug = await uniqueSlug(db, input.name);
    const row = await db
      .prepare(
        `INSERT INTO menu_items (slug, name, category_id, description, price_cents, sauces_enabled, spices_enabled,
                                 extras_enabled, is_available, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(
        slug,
        input.name.trim(),
        input.categoryId,
        input.description.trim(),
        input.priceCents,
        input.saucesEnabled ? 1 : 0,
        input.spicesEnabled ? 1 : 0,
        input.extrasEnabled ? 1 : 0,
        input.isAvailable ? 1 : 0,
        input.sortOrder,
        ts,
        ts,
      )
      .first<{ id: number }>();
    if (!row) throw new Error("Insert failed");
    id = row.id;
  } else {
    const r = await db
      .prepare(
        `UPDATE menu_items
            SET name = ?, category_id = ?, description = ?, price_cents = ?, sauces_enabled = ?,
                spices_enabled = ?, extras_enabled = ?, is_available = ?, sort_order = ?, updated_at = ?
          WHERE id = ?`,
      )
      .bind(
        input.name.trim(),
        input.categoryId,
        input.description.trim(),
        input.priceCents,
        input.saucesEnabled ? 1 : 0,
        input.spicesEnabled ? 1 : 0,
        input.extrasEnabled ? 1 : 0,
        input.isAvailable ? 1 : 0,
        input.sortOrder,
        ts,
        id,
      )
      .run();
    if (r.meta.changes === 0) throw new NotFoundError("Menu item not found");
  }

  // Replace ingredient links atomically, preserving per-item out-of-order flags for kept ingredients.
  const keepIds = resolved.map((r) => r.id);
  const stmts: D1PreparedStatement[] = [
    keepIds.length > 0
      ? db
          .prepare(
            `DELETE FROM menu_item_ingredients
              WHERE menu_item_id = ?
                AND ingredient_id NOT IN (SELECT value FROM json_each(?))`,
          )
          .bind(id, JSON.stringify(keepIds))
      : db.prepare("DELETE FROM menu_item_ingredients WHERE menu_item_id = ?").bind(id),
    ...resolved.map((r) =>
      db
        .prepare(
          `INSERT INTO menu_item_ingredients (menu_item_id, ingredient_id, is_removable, sort_order)
           VALUES (?, ?, ?, ?)
           ON CONFLICT (menu_item_id, ingredient_id)
           DO UPDATE SET is_removable = excluded.is_removable, sort_order = excluded.sort_order`,
        )
        .bind(id, r.id, r.removable ? 1 : 0, r.pos),
    ),
  ];
  await db.batch(stmts);
  return id;
}

/** Sets the item's image key, returning the previous key (so the caller can delete it from R2). */
export async function setItemImage(db: D1Database, itemId: number, key: string | null): Promise<string | null> {
  const prev = await db.prepare("SELECT image_key FROM menu_items WHERE id = ?").bind(itemId).first<{ image_key: string | null }>();
  if (!prev) throw new NotFoundError("Menu item not found");
  await db.prepare("UPDATE menu_items SET image_key = ?, updated_at = ? WHERE id = ?").bind(key, nowIso(), itemId).run();
  return prev.image_key;
}

export async function deleteMenuItem(db: D1Database, itemId: number): Promise<string | null> {
  const row = await db
    .prepare("DELETE FROM menu_items WHERE id = ? RETURNING image_key")
    .bind(itemId)
    .first<{ image_key: string | null }>();
  if (!row) throw new NotFoundError("Menu item not found");
  return row.image_key;
}

export class NotFoundError extends Error {}
