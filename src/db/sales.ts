import { nowIso } from "./client";
import type { AdminOrder, Expense, ExpensePaymentMethod, Sale, SaleItem, SalePaymentMethod } from "@/lib/types";
import type { ExpenseInput, SaleInput } from "@/lib/validation";

// ---------------------------------------------------------------------------
// Sales
// ---------------------------------------------------------------------------

interface SaleRow {
  id: number;
  sold_at: string;
  source: "manual" | "order";
  order_code: string | null;
  payment_method: SalePaymentMethod;
  items_json: string;
  total_cents: number;
  customer_name: string | null;
  note: string | null;
}

function parseItems(json: string): SaleItem[] {
  try {
    const raw = JSON.parse(json) as unknown;
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((i) => i && typeof i.name === "string")
      .map((i) => ({ name: i.name, quantity: Number(i.quantity) || 1, unitPriceCents: Number(i.unitPriceCents) || 0 }));
  } catch {
    return [];
  }
}

const toSale = (r: SaleRow): Sale => ({
  id: r.id,
  soldAt: r.sold_at,
  source: r.source,
  orderCode: r.order_code,
  paymentMethod: r.payment_method,
  items: parseItems(r.items_json),
  totalCents: r.total_cents,
  customerName: r.customer_name,
  note: r.note,
});

const SALE_SELECT = `SELECT s.id, s.sold_at, s.source, o.code AS order_code, s.payment_method, s.items_json,
                            s.total_cents, s.customer_name, s.note
                       FROM sales s LEFT JOIN orders o ON o.id = s.order_id`;

const itemsTotal = (items: SaleItem[]) => items.reduce((sum, i) => sum + i.quantity * i.unitPriceCents, 0);

export async function listSales(db: D1Database, start: string, end: string): Promise<Sale[]> {
  const { results } = await db
    .prepare(`${SALE_SELECT} WHERE s.sold_at >= ? AND s.sold_at < ? ORDER BY s.sold_at DESC, s.id DESC LIMIT 5000`)
    .bind(start, end)
    .all<SaleRow>();
  return results.map(toSale);
}

export async function getSale(db: D1Database, id: number): Promise<Sale | null> {
  const row = await db.prepare(`${SALE_SELECT} WHERE s.id = ?`).bind(id).first<SaleRow>();
  return row ? toSale(row) : null;
}

export async function createSale(db: D1Database, input: SaleInput): Promise<Sale> {
  const ts = nowIso();
  const row = await db
    .prepare(
      `INSERT INTO sales (sold_at, source, payment_method, items_json, total_cents, customer_name, note, created_at, updated_at)
       VALUES (?, 'manual', ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(input.soldAt, input.paymentMethod, JSON.stringify(input.items), itemsTotal(input.items), input.customerName, input.note, ts, ts)
    .first<{ id: number }>();
  return (await getSale(db, row!.id))!;
}

export async function updateSale(db: D1Database, id: number, input: SaleInput): Promise<Sale | null> {
  const r = await db
    .prepare(
      `UPDATE sales SET sold_at = ?, payment_method = ?, items_json = ?, total_cents = ?, customer_name = ?, note = ?, updated_at = ?
        WHERE id = ?`,
    )
    .bind(input.soldAt, input.paymentMethod, JSON.stringify(input.items), itemsTotal(input.items), input.customerName, input.note, nowIso(), id)
    .run();
  return r.meta.changes ? getSale(db, id) : null;
}

export async function deleteSale(db: D1Database, id: number): Promise<boolean> {
  const r = await db.prepare("DELETE FROM sales WHERE id = ?").bind(id).run();
  return r.meta.changes > 0;
}

/**
 * Statement that writes a completed website order into the sales book. Guarded so it only inserts
 * when the order really is completed, and at most once per order (order_id is UNIQUE). Meant to
 * run in the same batch as the status change.
 */
export function orderSaleStatement(db: D1Database, order: AdminOrder, soldAt: string): D1PreparedStatement {
  const items: SaleItem[] = order.items.map((i) => ({
    name: i.name,
    quantity: i.quantity,
    unitPriceCents: Math.round(i.lineTotalCents / i.quantity),
  }));
  if (order.deliveryFeeCents > 0) items.push({ name: "Delivery fee", quantity: 1, unitPriceCents: order.deliveryFeeCents });
  return db
    .prepare(
      `INSERT OR IGNORE INTO sales (sold_at, source, order_id, payment_method, items_json, total_cents, customer_name, created_at, updated_at)
       SELECT ?, 'order', id, ?, ?, total_cents, customer_name, ?, ? FROM orders WHERE id = ? AND status = 'completed'`,
    )
    .bind(soldAt, order.paymentMethod === "paystack" ? "online" : "cash", JSON.stringify(items), soldAt, soldAt, order.id);
}

// ---------------------------------------------------------------------------
// Expenses (money out)
// ---------------------------------------------------------------------------

interface ExpenseRow {
  id: number;
  spent_at: string;
  description: string;
  amount_cents: number;
  payment_method: ExpensePaymentMethod;
  note: string | null;
}

const toExpense = (r: ExpenseRow): Expense => ({
  id: r.id,
  spentAt: r.spent_at,
  description: r.description,
  amountCents: r.amount_cents,
  paymentMethod: r.payment_method,
  note: r.note,
});

const EXPENSE_SELECT = "SELECT id, spent_at, description, amount_cents, payment_method, note FROM expenses";

export async function listExpenses(db: D1Database, start: string, end: string): Promise<Expense[]> {
  const { results } = await db
    .prepare(`${EXPENSE_SELECT} WHERE spent_at >= ? AND spent_at < ? ORDER BY spent_at DESC, id DESC LIMIT 5000`)
    .bind(start, end)
    .all<ExpenseRow>();
  return results.map(toExpense);
}

export async function createExpense(db: D1Database, input: ExpenseInput): Promise<Expense> {
  const ts = nowIso();
  const row = await db
    .prepare(
      `INSERT INTO expenses (spent_at, description, amount_cents, payment_method, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id, spent_at, description, amount_cents, payment_method, note`,
    )
    .bind(input.spentAt, input.description, input.amountCents, input.paymentMethod, input.note, ts, ts)
    .first<ExpenseRow>();
  return toExpense(row!);
}

export async function updateExpense(db: D1Database, id: number, input: ExpenseInput): Promise<Expense | null> {
  const row = await db
    .prepare(
      `UPDATE expenses SET spent_at = ?, description = ?, amount_cents = ?, payment_method = ?, note = ?, updated_at = ?
        WHERE id = ? RETURNING id, spent_at, description, amount_cents, payment_method, note`,
    )
    .bind(input.spentAt, input.description, input.amountCents, input.paymentMethod, input.note, nowIso(), id)
    .first<ExpenseRow>();
  return row ? toExpense(row) : null;
}

export async function deleteExpense(db: D1Database, id: number): Promise<boolean> {
  const r = await db.prepare("DELETE FROM expenses WHERE id = ?").bind(id).run();
  return r.meta.changes > 0;
}
