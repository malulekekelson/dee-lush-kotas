"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { centsToRandsInput, formatZAR, randsToCents } from "@/lib/money";
import {
  SALE_PAYMENT_LABEL,
  type Expense,
  type ExpensePaymentMethod,
  type Menu,
  type Sale,
  type SalePaymentMethod,
} from "@/lib/types";
import { adminFetch, jsonBody } from "./api";

// ---------------------------------------------------------------------------
// Dates (South African time, UTC+2, no daylight saving)
// ---------------------------------------------------------------------------

const SAST_MS = 2 * 3600_000;
const sastToday = () => new Date(Date.now() + SAST_MS).toISOString().slice(0, 10);
const addDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const sastDay = (iso: string) => new Date(Date.parse(iso) + SAST_MS).toISOString().slice(0, 10);
/** ISO → value for <input type="datetime-local"> in SAST. */
const toLocalInput = (iso: string) => new Date(Date.parse(iso) + SAST_MS).toISOString().slice(0, 16);
const fromLocalInput = (v: string) => new Date(`${v}:00+02:00`).toISOString();
const fmtTime = (iso: string) => new Date(Date.parse(iso) + SAST_MS).toISOString().slice(11, 16);
const fmtDayLong = (ymd: string) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-ZA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const fmtDayShort = (ymd: string) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-ZA", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

type PeriodKey = "today" | "yesterday" | "week" | "month" | "lastMonth" | "custom";
const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "week", label: "This week" },
  { key: "month", label: "This month" },
  { key: "lastMonth", label: "Last month" },
  { key: "custom", label: "Pick dates" },
];

function periodRange(key: PeriodKey, custom: { from: string; to: string }): { from: string; to: string } {
  const today = sastToday();
  switch (key) {
    case "today":
      return { from: today, to: today };
    case "yesterday": {
      const y = addDays(today, -1);
      return { from: y, to: y };
    }
    case "week": {
      const dow = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 = Sunday
      return { from: addDays(today, -((dow + 6) % 7)), to: today };
    }
    case "month":
      return { from: `${today.slice(0, 8)}01`, to: today };
    case "lastMonth": {
      const firstThis = `${today.slice(0, 8)}01`;
      const lastPrev = addDays(firstThis, -1);
      return { from: `${lastPrev.slice(0, 8)}01`, to: lastPrev };
    }
    default:
      return custom;
  }
}

const SALE_METHODS: SalePaymentMethod[] = ["cash", "card", "eft", "online", "other"];
const EXPENSE_METHODS: ExpensePaymentMethod[] = ["cash", "card", "eft", "other"];
const METHOD_ICON: Record<SalePaymentMethod, string> = { cash: "💵", card: "💳", eft: "🏦", online: "🌐", other: "📱" };

const itemsSummary = (s: Sale) => s.items.map((i) => `${i.quantity}× ${i.name}`).join(", ") || "—";

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export function SalesBook() {
  const [period, setPeriod] = useState<PeriodKey>("today");
  const [custom, setCustom] = useState(() => ({ from: addDays(sastToday(), -6), to: sastToday() }));
  const range = periodRange(period, custom);

  const [sales, setSales] = useState<Sale[] | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"sales" | "expenses">("sales");
  const [menu, setMenu] = useState<Menu | null>(null);

  const [saleForm, setSaleForm] = useState<Sale | "new" | null>(null);
  const [expenseForm, setExpenseForm] = useState<Expense | "new" | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const q = new URLSearchParams(range);
      const r = await adminFetch<{ sales: Sale[]; expenses: Expense[] }>(`/sales?${q}`);
      setSales(r.sales);
      setExpenses(r.expenses);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range.from, range.to]);

  useEffect(() => {
    setSales(null);
    load();
  }, [load]);

  useEffect(() => {
    adminFetch<Menu>("/menu").then(setMenu, () => setMenu(null));
  }, []);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 3000);
    return () => clearTimeout(t);
  }, [flash]);

  const done = (text: string) => {
    setSaleForm(null);
    setExpenseForm(null);
    setFlash(text);
    load();
  };

  const totals = useMemo(() => {
    const byMethod = Object.fromEntries(SALE_METHODS.map((m) => [m, 0])) as Record<SalePaymentMethod, number>;
    let takings = 0;
    for (const s of sales ?? []) {
      takings += s.totalCents;
      byMethod[s.paymentMethod] += s.totalCents;
    }
    const spent = expenses.reduce((sum, e) => sum + e.amountCents, 0);
    const cashSpent = expenses.filter((e) => e.paymentMethod === "cash").reduce((sum, e) => sum + e.amountCents, 0);
    const top = new Map<string, number>();
    for (const s of sales ?? []) for (const i of s.items) if (i.name !== "Delivery fee") top.set(i.name, (top.get(i.name) ?? 0) + i.quantity);
    return {
      takings,
      spent,
      byMethod,
      cashInHand: byMethod.cash - cashSpent,
      count: sales?.length ?? 0,
      top: [...top.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
    };
  }, [sales, expenses]);

  const multiDay = range.from !== range.to;
  const days = useMemo(() => {
    const map = new Map<string, { sales: number; spent: number; count: number }>();
    for (const s of sales ?? []) {
      const d = map.get(sastDay(s.soldAt)) ?? { sales: 0, spent: 0, count: 0 };
      d.sales += s.totalCents;
      d.count += 1;
      map.set(sastDay(s.soldAt), d);
    }
    for (const e of expenses) {
      const d = map.get(sastDay(e.spentAt)) ?? { sales: 0, spent: 0, count: 0 };
      d.spent += e.amountCents;
      map.set(sastDay(e.spentAt), d);
    }
    return [...map.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [sales, expenses]);

  function downloadCsv() {
    const esc = (v: string | number | null) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [["Type", "Date", "Time", "Details", "Paid with", "Amount (R)", "Website order", "Customer", "Note"]];
    for (const s of sales ?? [])
      rows.push(["Sale", sastDay(s.soldAt), fmtTime(s.soldAt), itemsSummary(s), SALE_PAYMENT_LABEL[s.paymentMethod], (s.totalCents / 100).toFixed(2), s.orderCode ?? "", s.customerName ?? "", s.note ?? ""]);
    for (const e of expenses)
      rows.push(["Money spent", sastDay(e.spentAt), fmtTime(e.spentAt), e.description, SALE_PAYMENT_LABEL[e.paymentMethod], (-e.amountCents / 100).toFixed(2), "", "", e.note ?? ""]);
    const csv = rows.map((r) => r.map(esc).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = `dee-lush-sales-${range.from}${multiDay ? `-to-${range.to}` : ""}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const periodLabel = multiDay ? `${fmtDayShort(range.from)} – ${fmtDayShort(range.to)}` : fmtDayLong(range.from);

  return (
    <div className="space-y-6">
      {/* Title + actions */}
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="heading text-2xl text-gold">Sales book</h1>
          <p className="text-sm text-muted">{periodLabel}</p>
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <button className="btn-gold px-5 py-3 text-base" onClick={() => setSaleForm("new")}>
            ＋ Record a sale
          </button>
          <button className="btn-ghost py-3" onClick={() => setExpenseForm("new")}>
            － Money spent
          </button>
        </div>
      </div>
      {flash && <p className="rounded-xl border border-ok/40 bg-ok/10 p-3 text-sm font-semibold text-ok">✓ {flash}</p>}

      {/* Period */}
      <div className="flex flex-wrap items-center gap-2">
        {PERIODS.map((p) => (
          <button
            key={p.key}
            onClick={() => setPeriod(p.key)}
            className={`chip ${period === p.key ? "border-gold bg-gold font-semibold text-ink" : "border-coal-3 bg-coal-2 hover:border-gold/60"}`}
          >
            {p.label}
          </button>
        ))}
        {period === "custom" && (
          <span className="flex flex-wrap items-center gap-2">
            <input type="date" className="w-auto py-1.5" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, from: e.target.value }))} />
            <span className="text-muted">to</span>
            <input type="date" className="w-auto py-1.5" value={custom.to} min={custom.from} max={sastToday()} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, to: e.target.value }))} />
          </span>
        )}
      </div>

      {error && <p className="rounded-xl border border-bad/40 bg-bad/10 p-3 text-bad">{error}</p>}

      {/* Totals */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Money in (sales)" value={formatZAR(totals.takings)} sub={`${totals.count} sale${totals.count === 1 ? "" : "s"}`} tone="gold" />
        <Stat label="Money out (spent)" value={formatZAR(totals.spent)} sub={`${expenses.length} expense${expenses.length === 1 ? "" : "s"}`} />
        <Stat label="Left over" value={formatZAR(totals.takings - totals.spent)} sub="money in − money out" tone={totals.takings - totals.spent < 0 ? "bad" : "ok"} />
        <Stat label="Cash you should have" value={formatZAR(totals.cashInHand)} sub="cash sales − cash spent" />
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="card p-4">
          <p className="text-xs uppercase tracking-wide text-muted">How customers paid</p>
          <ul className="mt-2 space-y-1.5">
            {SALE_METHODS.filter((m) => m !== "online" || totals.byMethod.online > 0).map((m) => (
              <li key={m} className="flex justify-between">
                <span>
                  {METHOD_ICON[m]} {SALE_PAYMENT_LABEL[m]}
                </span>
                <span className="font-semibold">{formatZAR(totals.byMethod[m])}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="card p-4">
          <p className="text-xs uppercase tracking-wide text-muted">Best sellers</p>
          {totals.top.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No sales yet.</p>
          ) : (
            <ol className="mt-2 space-y-1.5">
              {totals.top.map(([name, qty], i) => (
                <li key={name} className="flex justify-between">
                  <span>
                    <span className="text-muted">{i + 1}.</span> {name}
                  </span>
                  <span className="font-semibold">{qty} sold</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      {multiDay && days.length > 0 && (
        <div className="card overflow-x-auto p-4">
          <p className="text-xs uppercase tracking-wide text-muted">Day by day</p>
          <table className="mt-2 w-full text-sm">
            <thead className="text-left text-muted">
              <tr>
                <th className="py-1 font-medium">Day</th>
                <th className="py-1 text-right font-medium">Sales</th>
                <th className="py-1 text-right font-medium">In</th>
                <th className="py-1 text-right font-medium">Out</th>
                <th className="py-1 text-right font-medium">Left over</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-coal-3">
              {days.map(([d, v]) => (
                <tr key={d}>
                  <td className="py-1.5">{fmtDayShort(d)}</td>
                  <td className="py-1.5 text-right">{v.count}</td>
                  <td className="py-1.5 text-right">{formatZAR(v.sales)}</td>
                  <td className="py-1.5 text-right text-muted">{v.spent ? formatZAR(v.spent) : "—"}</td>
                  <td className={`py-1.5 text-right font-semibold ${v.sales - v.spent < 0 ? "text-bad" : ""}`}>{formatZAR(v.sales - v.spent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Records */}
      <section>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button onClick={() => setTab("sales")} className={`chip ${tab === "sales" ? "border-gold bg-gold font-semibold text-ink" : "border-coal-3 bg-coal-2"}`}>
            Sales ({totals.count})
          </button>
          <button onClick={() => setTab("expenses")} className={`chip ${tab === "expenses" ? "border-gold bg-gold font-semibold text-ink" : "border-coal-3 bg-coal-2"}`}>
            Money spent ({expenses.length})
          </button>
          <button className="chip ml-auto border-coal-3 text-muted hover:text-cream" onClick={downloadCsv} disabled={!sales}>
            ⬇ Download (Excel)
          </button>
        </div>

        {sales === null ? (
          <p className="text-muted">Loading…</p>
        ) : tab === "sales" ? (
          sales.length === 0 ? (
            <Empty text="No sales recorded for this period." action="＋ Record a sale" onAction={() => setSaleForm("new")} />
          ) : (
            <DayGroups
              rows={sales}
              dayOf={(s) => sastDay(s.soldAt)}
              total={(s) => s.totalCents}
              render={(s) => (
                <button key={s.id} onClick={() => setSaleForm(s)} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-coal-2">
                  <span className="w-12 shrink-0 pt-0.5 text-sm text-muted">{fmtTime(s.soldAt)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{itemsSummary(s)}</span>
                    <span className="mt-0.5 flex flex-wrap gap-1.5 text-xs">
                      <span className="rounded-full bg-coal-3 px-2 py-0.5">
                        {METHOD_ICON[s.paymentMethod]} {SALE_PAYMENT_LABEL[s.paymentMethod]}
                      </span>
                      {s.source === "order" ? (
                        <span className="rounded-full bg-gold/15 px-2 py-0.5 text-gold">Website {s.orderCode ?? ""}</span>
                      ) : (
                        <span className="rounded-full bg-coal-3 px-2 py-0.5 text-muted">In person</span>
                      )}
                      {s.customerName && <span className="text-muted">{s.customerName}</span>}
                      {s.note && <span className="text-muted">📝 {s.note}</span>}
                    </span>
                  </span>
                  <span className="shrink-0 font-bold text-gold">{formatZAR(s.totalCents)}</span>
                </button>
              )}
            />
          )
        ) : expenses.length === 0 ? (
          <Empty text="No money spent recorded for this period." action="－ Money spent" onAction={() => setExpenseForm("new")} />
        ) : (
          <DayGroups
            rows={expenses}
            dayOf={(e) => sastDay(e.spentAt)}
            total={(e) => e.amountCents}
            render={(e) => (
              <button key={e.id} onClick={() => setExpenseForm(e)} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-coal-2">
                <span className="w-12 shrink-0 pt-0.5 text-sm text-muted">{fmtTime(e.spentAt)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{e.description}</span>
                  <span className="mt-0.5 flex flex-wrap gap-1.5 text-xs">
                    <span className="rounded-full bg-coal-3 px-2 py-0.5">
                      {METHOD_ICON[e.paymentMethod]} {SALE_PAYMENT_LABEL[e.paymentMethod]}
                    </span>
                    {e.note && <span className="text-muted">📝 {e.note}</span>}
                  </span>
                </span>
                <span className="shrink-0 font-bold text-bad">−{formatZAR(e.amountCents)}</span>
              </button>
            )}
          />
        )}
      </section>

      {saleForm && <SaleSheet sale={saleForm === "new" ? null : saleForm} menu={menu} onClose={() => setSaleForm(null)} onDone={done} />}
      {expenseForm && <ExpenseSheet expense={expenseForm === "new" ? null : expenseForm} onClose={() => setExpenseForm(null)} onDone={done} />}
    </div>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: "gold" | "ok" | "bad" }) {
  const color = tone === "gold" ? "text-gold" : tone === "ok" ? "text-ok" : tone === "bad" ? "text-bad" : "text-cream";
  return (
    <div className="card p-4">
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${color}`}>{value}</p>
      <p className="mt-0.5 text-xs text-muted">{sub}</p>
    </div>
  );
}

function Empty({ text, action, onAction }: { text: string; action: string; onAction: () => void }) {
  return (
    <div className="rounded-2xl border border-dashed border-coal-3 p-10 text-center">
      <p className="text-muted">{text}</p>
      <button className="btn-ghost mt-3" onClick={onAction}>
        {action}
      </button>
    </div>
  );
}

function DayGroups<T>({ rows, dayOf, total, render }: { rows: T[]; dayOf: (r: T) => string; total: (r: T) => number; render: (r: T) => React.ReactNode }) {
  const groups: [string, T[]][] = [];
  for (const r of rows) {
    const d = dayOf(r);
    const g = groups.at(-1);
    if (g && g[0] === d) g[1].push(r);
    else groups.push([d, [r]]);
  }
  return (
    <div className="space-y-4">
      {groups.map(([d, list]) => (
        <div key={d} className="card overflow-hidden">
          <div className="flex justify-between border-b border-coal-3 bg-coal-2 px-4 py-2 text-sm">
            <span className="font-semibold">{fmtDayLong(d)}</span>
            <span className="font-semibold text-muted">{formatZAR(list.reduce((s, r) => s + total(r), 0))}</span>
          </div>
          <div className="divide-y divide-coal-3">{list.map(render)}</div>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Record / edit a sale
// ---------------------------------------------------------------------------

interface LineDraft {
  key: number;
  name: string;
  quantity: number;
  price: string; // rands, as typed
}

let lineKey = 0;

function SaleSheet({ sale, menu, onClose, onDone }: { sale: Sale | null; menu: Menu | null; onClose: () => void; onDone: (msg: string) => void }) {
  const [lines, setLines] = useState<LineDraft[]>(() =>
    (sale?.items ?? []).map((i) => ({ key: ++lineKey, name: i.name, quantity: i.quantity, price: centsToRandsInput(i.unitPriceCents) })),
  );
  const [method, setMethod] = useState<SalePaymentMethod>(sale?.paymentMethod ?? "cash");
  const [when, setWhen] = useState(() => toLocalInput(sale?.soldAt ?? new Date().toISOString()));
  const [customer, setCustomer] = useState(sale?.customerName ?? "");
  const [note, setNote] = useState(sale?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const priced = lines.map((l) => ({ ...l, cents: randsToCents(l.price) }));
  const total = priced.reduce((s, l) => s + (l.cents ?? 0) * l.quantity, 0);

  function addItem(name: string, priceCents: number) {
    setLines((prev) => {
      const price = centsToRandsInput(priceCents);
      const existing = prev.find((l) => l.name === name && l.price === price);
      if (existing) return prev.map((l) => (l === existing ? { ...l, quantity: l.quantity + 1 } : l));
      return [...prev, { key: ++lineKey, name, quantity: 1, price }];
    });
  }
  const patch = (key: number, p: Partial<LineDraft>) => setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...p } : l)));
  const remove = (key: number) => setLines((prev) => prev.filter((l) => l.key !== key));

  async function save() {
    setErr(null);
    if (lines.length === 0) return setErr("Tap the items that were sold, or add an item.");
    const bad = priced.find((l) => !l.name.trim() || l.cents === null);
    if (bad) return setErr(!bad.name.trim() ? "Every item needs a name." : `Check the price of “${bad.name}” — type it like 25 or 25.50.`);
    if (!when) return setErr("Pick the date and time of the sale.");
    setBusy(true);
    try {
      const body = jsonBody({
        soldAt: fromLocalInput(when),
        paymentMethod: method,
        items: priced.map((l) => ({ name: l.name.trim(), quantity: l.quantity, unitPriceCents: l.cents })),
        customerName: customer,
        note,
      });
      if (sale) await adminFetch(`/sales/${sale.id}`, { method: "PATCH", body });
      else await adminFetch("/sales", { method: "POST", body });
      onDone(sale ? "Sale updated." : `Sale of ${formatZAR(total)} recorded.`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function del() {
    if (!sale || !confirm(`Delete this sale of ${formatZAR(sale.totalCents)}? This can't be undone.`)) return;
    setBusy(true);
    try {
      await adminFetch(`/sales/${sale.id}`, { method: "DELETE" });
      onDone("Sale deleted.");
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  const items = (menu?.items ?? []).filter((i) => i.isAvailable);

  return (
    <Sheet
      open
      onClose={onClose}
      title={sale ? "Edit sale" : "Record a sale"}
      footer={
        <div className="space-y-2">
          {err && <p className="text-sm text-bad">{err}</p>}
          <div className="flex gap-2">
            {sale && (
              <button className="btn-danger" disabled={busy} onClick={del}>
                Delete
              </button>
            )}
            <button className="btn-gold flex-1 py-3 text-base" disabled={busy} onClick={save}>
              {busy ? "Saving…" : `${sale ? "Save changes" : "Save sale"} · ${formatZAR(total)}`}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {sale?.source === "order" && (
          <p className="rounded-xl border border-gold/30 bg-gold/10 p-3 text-sm text-gold-soft">
            Added automatically from website order <strong>{sale.orderCode ?? ""}</strong>. You can still change it — e.g. if they paid by card instead of cash.
          </p>
        )}

        {/* Quick pick */}
        <div>
          <p className="label">Tap what was sold</p>
          {menu === null ? (
            <p className="text-sm text-muted">Loading menu…</p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {items.map((i) => (
                <button
                  key={i.id}
                  type="button"
                  onClick={() => addItem(i.name, i.priceCents)}
                  className="rounded-xl border border-coal-3 bg-coal-2 px-3 py-2.5 text-left text-sm transition hover:border-gold active:scale-[0.98]"
                >
                  <span className="block font-semibold leading-tight">{i.name}</span>
                  <span className="text-gold">{formatZAR(i.priceCents)}</span>
                </button>
              ))}
              {(menu.extras ?? []).length > 0 && (
                <details className="col-span-2">
                  <summary className="cursor-pointer text-sm text-muted">Add-ons</summary>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {menu.extras.map((x) => (
                      <button
                        key={x.id}
                        type="button"
                        onClick={() => addItem(x.name, x.priceCents)}
                        className="rounded-xl border border-coal-3 bg-coal-2 px-3 py-2 text-left text-sm hover:border-gold"
                      >
                        <span className="block font-semibold leading-tight">{x.name}</span>
                        <span className="text-gold">+{formatZAR(x.priceCents)}</span>
                      </button>
                    ))}
                  </div>
                </details>
              )}
            </div>
          )}
        </div>

        {/* Lines */}
        <div>
          <p className="label">This sale</p>
          {lines.length === 0 ? (
            <p className="rounded-xl border border-dashed border-coal-3 p-4 text-center text-sm text-muted">Nothing yet — tap items above.</p>
          ) : (
            <ul className="space-y-2">
              {priced.map((l) => (
                <li key={l.key} className="rounded-xl border border-coal-3 bg-coal-2 p-2.5">
                  <div className="flex items-center gap-2">
                    <input aria-label="Item name" className="min-w-0 flex-1 py-1.5" value={l.name} onChange={(e) => patch(l.key, { name: e.target.value })} placeholder="Item" />
                    <button type="button" aria-label="Remove" onClick={() => remove(l.key)} className="rounded-lg px-2 py-1 text-muted hover:bg-coal-3 hover:text-bad">
                      ✕
                    </button>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="flex items-center rounded-lg border border-coal-3">
                      <button type="button" aria-label="Less" className="px-3 py-1.5 text-lg" onClick={() => (l.quantity > 1 ? patch(l.key, { quantity: l.quantity - 1 }) : remove(l.key))}>
                        −
                      </button>
                      <span className="w-8 text-center font-semibold">{l.quantity}</span>
                      <button type="button" aria-label="More" className="px-3 py-1.5 text-lg" onClick={() => patch(l.key, { quantity: Math.min(999, l.quantity + 1) })}>
                        +
                      </button>
                    </div>
                    <span className="text-sm text-muted">× R</span>
                    <input
                      aria-label="Price each"
                      inputMode="decimal"
                      className={`w-20 py-1.5 ${l.cents === null ? "border-bad" : ""}`}
                      value={l.price}
                      onChange={(e) => patch(l.key, { price: e.target.value })}
                    />
                    <span className="ml-auto font-semibold">{l.cents === null ? "—" : formatZAR(l.cents * l.quantity)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="btn-ghost mt-2 w-full text-sm" onClick={() => setLines((p) => [...p, { key: ++lineKey, name: "", quantity: 1, price: "" }])}>
            ＋ Something not on the menu
          </button>
        </div>

        {/* Payment */}
        <div>
          <p className="label">How did they pay?</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {SALE_METHODS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMethod(m)}
                className={`rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition ${method === m ? "border-gold bg-gold/15 text-gold" : "border-coal-3 bg-coal-2 hover:border-gold/50"}`}
              >
                {METHOD_ICON[m]} {SALE_PAYMENT_LABEL[m]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="sale-when">When</label>
            <input id="sale-when" type="datetime-local" value={when} max={toLocalInput(new Date().toISOString())} onChange={(e) => setWhen(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="sale-cust">Customer (optional)</label>
            <input id="sale-cust" value={customer} maxLength={80} onChange={(e) => setCustomer(e.target.value)} placeholder="Name" />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="sale-note">Note (optional)</label>
          <input id="sale-note" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="e.g. discount, owes R10, staff meal" />
        </div>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Record / edit money spent
// ---------------------------------------------------------------------------

const EXPENSE_IDEAS = ["Bread", "Polony / meat", "Potatoes / chips", "Cooking oil", "Cheese", "Sauces", "Gas", "Packaging", "Transport", "Airtime / data"];

function ExpenseSheet({ expense, onClose, onDone }: { expense: Expense | null; onClose: () => void; onDone: (msg: string) => void }) {
  const [description, setDescription] = useState(expense?.description ?? "");
  const [amount, setAmount] = useState(expense ? centsToRandsInput(expense.amountCents) : "");
  const [method, setMethod] = useState<ExpensePaymentMethod>(expense?.paymentMethod ?? "cash");
  const [when, setWhen] = useState(() => toLocalInput(expense?.spentAt ?? new Date().toISOString()));
  const [note, setNote] = useState(expense?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const cents = randsToCents(amount);

  async function save() {
    setErr(null);
    if (!description.trim()) return setErr("Say what the money was spent on.");
    if (!cents) return setErr("Enter the amount, like 150 or 89.99.");
    setBusy(true);
    try {
      const body = jsonBody({ spentAt: fromLocalInput(when), description, amountCents: cents, paymentMethod: method, note });
      if (expense) await adminFetch(`/expenses/${expense.id}`, { method: "PATCH", body });
      else await adminFetch("/expenses", { method: "POST", body });
      onDone(expense ? "Expense updated." : `${formatZAR(cents)} spent on ${description.trim()} recorded.`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function del() {
    if (!expense || !confirm(`Delete “${expense.description}” (${formatZAR(expense.amountCents)})?`)) return;
    setBusy(true);
    try {
      await adminFetch(`/expenses/${expense.id}`, { method: "DELETE" });
      onDone("Expense deleted.");
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={expense ? "Edit money spent" : "Money spent"}
      footer={
        <div className="space-y-2">
          {err && <p className="text-sm text-bad">{err}</p>}
          <div className="flex gap-2">
            {expense && (
              <button className="btn-danger" disabled={busy} onClick={del}>
                Delete
              </button>
            )}
            <button className="btn-gold flex-1 py-3 text-base" disabled={busy} onClick={save}>
              {busy ? "Saving…" : expense ? "Save changes" : `Save${cents ? ` · ${formatZAR(cents)}` : ""}`}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        <div>
          <label className="label" htmlFor="exp-desc">What was it for?</label>
          <input id="exp-desc" value={description} maxLength={120} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Bread from the bakery" />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {EXPENSE_IDEAS.map((idea) => (
              <button key={idea} type="button" onClick={() => setDescription(idea)} className="chip border-coal-3 bg-coal-2 py-1 text-xs hover:border-gold">
                {idea}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="label" htmlFor="exp-amt">Amount (R)</label>
          <input id="exp-amt" inputMode="decimal" className="text-lg" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
        </div>
        <div>
          <p className="label">Paid with</p>
          <div className="grid grid-cols-2 gap-2">
            {EXPENSE_METHODS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMethod(m)}
                className={`rounded-xl border px-3 py-2.5 text-left text-sm font-semibold ${method === m ? "border-gold bg-gold/15 text-gold" : "border-coal-3 bg-coal-2 hover:border-gold/50"}`}
              >
                {METHOD_ICON[m]} {SALE_PAYMENT_LABEL[m]}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="label" htmlFor="exp-when">When</label>
          <input id="exp-when" type="datetime-local" value={when} max={toLocalInput(new Date().toISOString())} onChange={(e) => setWhen(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="exp-note">Note (optional)</label>
          <input id="exp-note" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="e.g. from Shoprite, receipt in drawer" />
        </div>
      </div>
    </Sheet>
  );
}
