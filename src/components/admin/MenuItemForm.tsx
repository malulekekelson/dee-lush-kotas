"use client";

/* eslint-disable @next/next/no-img-element */
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { FoodImage } from "@/components/ui/FoodImage";
import { IMAGE_TYPES, MAX_IMAGE_BYTES } from "@/lib/media";
import { centsToRandsInput, randsToCents } from "@/lib/money";
import type { Menu, MenuItem } from "@/lib/types";
import { adminFetch, jsonBody } from "./api";

type AdminMenu = Menu & { ingredients: { id: number; name: string }[] };
interface IngredientDraft {
  name: string;
  removable: boolean;
}

const NEW_CATEGORY = "__new__";

export function MenuItemForm({ base, itemId }: { base: string; itemId?: number }) {
  const router = useRouter();
  const [menu, setMenu] = useState<AdminMenu | null>(null);
  const [item, setItem] = useState<MenuItem | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("kotas");
  const [newCategory, setNewCategory] = useState("");
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");
  const [saucesEnabled, setSaucesEnabled] = useState(true);
  const [spicesEnabled, setSpicesEnabled] = useState(true);
  const [extrasEnabled, setExtrasEnabled] = useState(false);
  const [isAvailable, setIsAvailable] = useState(true);
  const [sortOrder, setSortOrder] = useState("0");
  const [ingredients, setIngredients] = useState<IngredientDraft[]>([]);
  const [ingInput, setIngInput] = useState("");

  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminFetch<AdminMenu>("/menu").then(
      (m) => {
        setMenu(m);
        if (itemId !== undefined) {
          const it = m.items.find((i) => i.id === itemId);
          if (!it) return setLoadError("Menu item not found.");
          setItem(it);
          setName(it.name);
          setCategoryId(it.categoryId);
          setPrice(centsToRandsInput(it.priceCents));
          setDescription(it.description);
          setSaucesEnabled(it.saucesEnabled);
          setSpicesEnabled(it.spicesEnabled);
          setExtrasEnabled(it.extrasEnabled);
          setIsAvailable(it.isAvailable);
          setSortOrder(String(it.sortOrder));
          setIngredients(it.ingredients.map((i) => ({ name: i.name, removable: i.removable })));
        } else {
          setSortOrder(String(m.items.length + 1));
        }
      },
      (e: Error) => setLoadError(e.message),
    );
  }, [itemId]);

  function addIngredient(raw: string) {
    const n = raw.trim();
    if (!n || ingredients.some((i) => i.name.toLowerCase() === n.toLowerCase())) return;
    const known = menu?.ingredients.find((i) => i.name.toLowerCase() === n.toLowerCase());
    setIngredients((prev) => [...prev, { name: known?.name ?? n, removable: true }]);
    setIngInput("");
  }

  function pickFile(f: File | null) {
    setFileError(null);
    if (!f) return setFile(null);
    if (!(f.type in IMAGE_TYPES)) return setFileError("Use a JPEG, PNG or WebP image.");
    if (f.size > MAX_IMAGE_BYTES) return setFileError("Image must be 5 MB or smaller.");
    setFile(f);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const priceCents = randsToCents(price);
    if (priceCents === null || priceCents <= 0) return setError("Enter a price in rand, e.g. 28 or 28.50.");
    const isNewCat = categoryId === NEW_CATEGORY;
    const catName = newCategory.trim();
    const catId = isNewCat ? catName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") : categoryId;
    if (isNewCat && catId.length < 2) return setError("Enter a category name.");

    setSaving(true);
    try {
      const payload = {
        name,
        categoryId: catId,
        categoryName: isNewCat ? catName : undefined,
        description,
        priceCents,
        saucesEnabled,
        spicesEnabled,
        extrasEnabled,
        isAvailable,
        sortOrder: Number(sortOrder) || 0,
        ingredients,
      };
      let id = itemId;
      if (id === undefined) {
        const res = await adminFetch<{ id: number }>("/menu", { method: "POST", body: jsonBody(payload) });
        id = res.id;
      } else {
        await adminFetch(`/menu/${id}`, { method: "PUT", body: jsonBody(payload) });
      }
      if (file) {
        const fd = new FormData();
        fd.append("file", file);
        await adminFetch(`/menu/${id}/image`, { method: "POST", body: fd });
      }
      router.push(`${base}/menu`);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function removePhoto() {
    if (!itemId || !confirm("Remove this photo?")) return;
    try {
      await adminFetch(`/menu/${itemId}/image`, { method: "DELETE" });
      setItem((it) => (it ? { ...it, imageUrl: null, imageKey: null } : it));
    } catch (e) {
      alert((e as Error).message);
    }
  }

  async function deleteItem() {
    if (!itemId || !confirm(`Delete ${name} from the menu? Past orders keep their details.`)) return;
    try {
      await adminFetch(`/menu/${itemId}`, { method: "DELETE" });
      router.push(`${base}/menu`);
    } catch (e) {
      alert((e as Error).message);
    }
  }

  if (loadError) return <p className="text-bad">{loadError}</p>;
  if (!menu) return <p className="text-muted">Loading…</p>;

  const unusedIngredients = menu.ingredients.filter((i) => !ingredients.some((d) => d.name.toLowerCase() === i.name.toLowerCase()));

  return (
    <form onSubmit={save} className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="heading text-2xl text-gold">{itemId ? `Edit ${item?.name ?? ""}` : "New menu item"}</h1>
        <button type="button" className="text-sm text-muted hover:text-cream" onClick={() => router.push(`${base}/menu`)}>
          Cancel
        </button>
      </div>

      {/* Photo */}
      <section className="card p-4">
        <p className="label">Photo</p>
        <div className="flex flex-wrap items-center gap-4">
          <div className="h-32 w-40 overflow-hidden rounded-xl bg-coal-2">
            {preview ? (
              <img src={preview} alt="Selected" className="h-full w-full object-cover" />
            ) : (
              <FoodImage src={item?.imageUrl ?? null} alt={name || "Menu item"} categoryId={categoryId} />
            )}
          </div>
          <div className="space-y-2">
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => pickFile(e.target.files?.[0] ?? null)} className="text-sm" />
            <p className="text-xs text-muted">JPEG, PNG or WebP · max 5 MB · stored in R2</p>
            {fileError && <p className="text-sm text-bad">{fileError}</p>}
            {item?.imageUrl && !file && (
              <button type="button" className="text-sm text-bad hover:underline" onClick={removePhoto}>
                Remove current photo
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="card grid gap-4 p-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="m-name">Name</label>
          <input id="m-name" required value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
        </div>
        <div>
          <label className="label" htmlFor="m-cat">Category</label>
          <select id="m-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            {menu.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
            <option value={NEW_CATEGORY}>+ New category…</option>
          </select>
          {categoryId === NEW_CATEGORY && (
            <input className="mt-2" placeholder="Category name, e.g. Drinks" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} />
          )}
        </div>
        <div>
          <label className="label" htmlFor="m-price">Price (R)</label>
          <input id="m-price" required inputMode="decimal" placeholder="28" value={price} onChange={(e) => setPrice(e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="m-desc">Description</label>
          <textarea id="m-desc" rows={2} maxLength={400} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="m-sort">Display order</label>
          <input id="m-sort" inputMode="numeric" value={sortOrder} onChange={(e) => setSortOrder(e.target.value.replace(/\D/g, ""))} />
        </div>
        <div className="flex flex-col justify-end gap-2 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={saucesEnabled} onChange={(e) => setSaucesEnabled(e.target.checked)} /> Customer chooses sauces
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={spicesEnabled} onChange={(e) => setSpicesEnabled(e.target.checked)} /> Customer can add spices
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={extrasEnabled} onChange={(e) => setExtrasEnabled(e.target.checked)} /> Offer paid add-ons
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={isAvailable} onChange={(e) => setIsAvailable(e.target.checked)} /> Available to order
          </label>
        </div>
      </section>

      <section className="card p-4">
        <p className="label">Ingredients</p>
        <p className="mb-3 text-xs text-muted">
          “Removable” lets customers leave it out (no atchaar, no lettuce…). Include an ingredient named <strong>Sauce</strong> to make a sauce
          choice part of the item.
        </p>
        <ul className="space-y-2">
          {ingredients.map((ing, idx) => (
            <li key={ing.name} className="flex items-center gap-3 rounded-xl border border-coal-3 bg-coal-2 px-3 py-2">
              <span className="flex-1 font-medium">{ing.name}</span>
              <label className="flex items-center gap-1.5 text-sm text-muted">
                <input
                  type="checkbox"
                  checked={ing.removable}
                  onChange={(e) => setIngredients((prev) => prev.map((p, i) => (i === idx ? { ...p, removable: e.target.checked } : p)))}
                />
                Removable
              </label>
              <button
                type="button"
                className="px-1 text-muted hover:text-cream disabled:opacity-30"
                disabled={idx === 0}
                aria-label="Move up"
                onClick={() =>
                  setIngredients((prev) => {
                    const next = [...prev];
                    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                    return next;
                  })
                }
              >
                ↑
              </button>
              <button type="button" className="px-1 text-bad" aria-label={`Remove ${ing.name}`} onClick={() => setIngredients((prev) => prev.filter((_, i) => i !== idx))}>
                ✕
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex gap-2">
          <input
            list="known-ingredients"
            placeholder="Add ingredient (existing or new)"
            value={ingInput}
            onChange={(e) => setIngInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addIngredient(ingInput);
              }
            }}
          />
          <datalist id="known-ingredients">
            {unusedIngredients.map((i) => (
              <option key={i.id} value={i.name} />
            ))}
          </datalist>
          <button type="button" className="btn-ghost shrink-0" onClick={() => addIngredient(ingInput)}>
            Add
          </button>
        </div>
      </section>

      {error && <p className="rounded-xl border border-bad/40 bg-bad/10 p-3 text-bad">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button className="btn-gold flex-1" disabled={saving}>
          {saving ? "Saving…" : itemId ? "Save changes" : "Create item"}
        </button>
        {itemId && (
          <button type="button" className="btn-danger" onClick={deleteItem}>
            Delete item
          </button>
        )}
      </div>
    </form>
  );
}
