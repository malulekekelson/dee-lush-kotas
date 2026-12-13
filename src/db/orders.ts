import { bool, nowIso } from "./client";
import { orderSaleStatement } from "./sales";
import { sastDayBounds } from "@/lib/hours";
import type {
  AdminOrder,
  DailySummary,
  Fulfillment,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PublicOrder,
  Quote,
} from "@/lib/types";
import { CANCELLABLE, NEXT_STATUS } from "@/lib/types";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 chars, no 0/O/1/I

export function randomCode(length: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => CODE_ALPHABET[b % 32]).join("");
}

export const newOrderCode = () => `DLK-${randomCode(6)}`;
export const newPaystackReference = (code: string) => `${code}-${randomCode(6)}`;

interface OrderRow {
  id: number;
  code: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  fulfillment: Fulfillment;
  delivery_address: string | null;
  notes: string | null;
  is_preorder: number;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  status: OrderStatus;
  subtotal_cents: number;
  delivery_fee_cents: number;
  total_cents: number;
  cash_change_for_cents: number | null;
  paystack_reference: string | null;
  paystack_access_code: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
  items_json: string;
}

const ORDER_SELECT = `
  SELECT o.*,
         (SELECT json_group_array(json_object(
                   'name', oi.name, 'quantity', oi.quantity, 'line_total_cents', oi.line_total_cents,
                   'sauces', json(oi.sauces_json), 'spices', json(oi.spices_json), 'removed', json(oi.removed_json),
                   'extras', json(oi.extras_json), 'notes', oi.notes))
            FROM order_items oi WHERE oi.order_id = o.id) AS items_json
    FROM orders o`;

interface ItemJson {
  name: string;
  quantity: number;
  line_total_cents: number;
  sauces: string[];
  spices?: string[];
  removed: (string | { outOfOrder: string })[];
  extras: { name: string; price_cents: number }[];
  notes: string | null;
}

function parseItems(json: string) {
  const items = JSON.parse(json || "[]") as ItemJson[];
  return items.map((i) => {
    const removed = i.removed.filter((r): r is string => typeof r === "string");
    const outOfOrder = i.removed.filter((r): r is { outOfOrder: string } => typeof r === "object").map((r) => r.outOfOrder);
    return {
      name: i.name,
      quantity: i.quantity,
      lineTotalCents: i.line_total_cents,
      sauces: i.sauces,
      spices: i.spices ?? [],
      removed,
      outOfOrder,
      extras: i.extras.map((e) => ({ name: e.name, priceCents: e.price_cents })),
      notes: i.notes,
    };
  });
}

function toAdmin(r: OrderRow): AdminOrder {
  return {
    id: r.id,
    code: r.code,
    customerName: r.customer_name,
    customerPhone: r.customer_phone,
    customerEmail: r.customer_email,
    fulfillment: r.fulfillment,
    deliveryAddress: r.delivery_address,
    notes: r.notes,
    isPreorder: bool(r.is_preorder),
    paymentMethod: r.payment_method,
    paymentStatus: r.payment_status,
    status: r.status,
    subtotalCents: r.subtotal_cents,
    deliveryFeeCents: r.delivery_fee_cents,
    totalCents: r.total_cents,
    cashChangeForCents: r.cash_change_for_cents,
    paystackReference: r.paystack_reference,
    paidAt: r.paid_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    items: parseItems(r.items_json),
  };
}

export function paystackCheckoutUrl(accessCode: string) {
  return `https://checkout.paystack.com/${encodeURIComponent(accessCode)}`;
}

function toPublic(r: OrderRow): PublicOrder {
  const awaitingOnline =
    r.payment_method === "paystack" && r.status === "pending_payment" && r.payment_status !== "paid" && r.paystack_access_code;
  return {
    code: r.code,
    firstName: r.customer_name.trim().split(/\s+/)[0] ?? "",
    status: r.status,
    paymentMethod: r.payment_method,
    paymentStatus: r.payment_status,
    fulfillment: r.fulfillment,
    isPreorder: bool(r.is_preorder),
    totalCents: r.total_cents,
    subtotalCents: r.subtotal_cents,
    deliveryFeeCents: r.delivery_fee_cents,
    createdAt: r.created_at,
    items: parseItems(r.items_json).map(({ outOfOrder: _o, ...rest }) => rest),
    paymentUrl: awaitingOnline ? paystackCheckoutUrl(r.paystack_access_code!) : null,
  };
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

export interface NewOrder {
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  fulfillment: Fulfillment;
  deliveryAddress: string | null;
  notes: string | null;
  isPreorder: boolean;
  paymentMethod: PaymentMethod;
  cashChangeForCents: number | null;
  quote: Quote;
}

export async function createOrder(db: D1Database, input: NewOrder): Promise<{ id: number; code: string; reference: string | null }> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const code = newOrderCode();
    const reference = input.paymentMethod === "paystack" ? newPaystackReference(code) : null;
    const ts = nowIso();
    const isCash = input.paymentMethod === "cash";
    const stmts: D1PreparedStatement[] = [
      db
        .prepare(
          `INSERT INTO orders (code, customer_name, customer_phone, customer_email, fulfillment, delivery_address, notes,
                               is_preorder, payment_method, payment_status, status, subtotal_cents, delivery_fee_cents,
                               total_cents, cash_change_for_cents, paystack_reference, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          code,
          input.customerName,
          input.customerPhone,
          input.customerEmail,
          input.fulfillment,
          input.deliveryAddress,
          input.notes,
          input.isPreorder ? 1 : 0,
          input.paymentMethod,
          isCash ? "pending_cash" : "unpaid",
          isCash ? "received" : "pending_payment",
          input.quote.subtotalCents,
          input.quote.deliveryFeeCents,
          input.quote.totalCents,
          input.cashChangeForCents,
          reference,
          ts,
          ts,
        ),
      ...input.quote.lines.map((l) =>
        db
          .prepare(
            `INSERT INTO order_items (order_id, menu_item_id, name, quantity, unit_price_cents, line_total_cents,
                                      sauces_json, spices_json, removed_json, extras_json, notes)
             VALUES ((SELECT id FROM orders WHERE code = ?), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            code,
            l.menuItemId,
            l.name,
            l.quantity,
            l.unitPriceCents,
            l.lineTotalCents,
            JSON.stringify(l.sauces),
            JSON.stringify(l.spices),
            JSON.stringify([...l.removed, ...l.outOfOrder.map((o) => ({ outOfOrder: o }))]),
            JSON.stringify(l.extras.map((e) => ({ name: e.name, price_cents: e.priceCents }))),
            l.notes,
          ),
      ),
    ];
    try {
      await db.batch(stmts); // a D1 batch runs as one transaction
      const row = await db.prepare("SELECT id FROM orders WHERE code = ?").bind(code).first<{ id: number }>();
      return { id: row!.id, code, reference };
    } catch (err) {
      if (String(err).includes("UNIQUE") && attempt < 3) continue; // code collision: retry with a new code
      throw err;
    }
  }
  throw new Error("Could not allocate an order code");
}

export async function setPaystackAccessCode(db: D1Database, orderId: number, accessCode: string) {
  await db.prepare("UPDATE orders SET paystack_access_code = ?, updated_at = ? WHERE id = ?").bind(accessCode, nowIso(), orderId).run();
}

/** Used when Paystack initialisation fails so the order never reaches the kitchen. */
export async function cancelUnpaidOrder(db: D1Database, orderId: number) {
  await db
    .prepare("UPDATE orders SET status = 'cancelled', payment_status = 'failed', updated_at = ? WHERE id = ? AND payment_status <> 'paid'")
    .bind(nowIso(), orderId)
    .run();
}

// ---------------------------------------------------------------------------
// Read
// ---------------------------------------------------------------------------

export async function getOrderRowByCode(db: D1Database, code: string) {
  return db.prepare(`${ORDER_SELECT} WHERE o.code = ?`).bind(code).first<OrderRow>();
}

export async function getPublicOrder(db: D1Database, code: string): Promise<PublicOrder | null> {
  const row = await getOrderRowByCode(db, code);
  return row ? toPublic(row) : null;
}

export interface OrderLookupHit {
  code: string;
  status: OrderStatus;
  totalCents: number;
  createdAt: string;
}

const firstWord = (s: string) => (s.trim().split(/\s+/)[0] ?? "").toLowerCase();

/** Recent orders for a phone number whose first name matches (case-insensitive). Newest first. */
export async function findRecentOrders(db: D1Database, phone: string, name: string, sinceIso: string): Promise<OrderLookupHit[]> {
  const { results } = await db
    .prepare(
      `SELECT code, customer_name, status, total_cents, created_at FROM orders
       WHERE customer_phone = ? AND created_at >= ? ORDER BY created_at DESC LIMIT 20`,
    )
    .bind(phone, sinceIso)
    .all<{ code: string; customer_name: string; status: OrderStatus; total_cents: number; created_at: string }>();
  const wanted = firstWord(name);
  return results
    .filter((r) => firstWord(r.customer_name) === wanted)
    .slice(0, 5)
    .map((r) => ({ code: r.code, status: r.status, totalCents: r.total_cents, createdAt: r.created_at }));
}

const LOOKUP_LIMIT = 10;
const LOOKUP_WINDOW_MS = 15 * 60 * 1000;

/** Counts a lookup for this IP; returns false when it is over 10 lookups per 15 minutes. */
export async function allowOrderLookup(db: D1Database, ip: string): Promise<boolean> {
  const now = new Date();
  const windowFloor = new Date(now.getTime() - LOOKUP_WINDOW_MS).toISOString();
  const row = await db
    .prepare(
      `INSERT INTO order_lookup_attempts (ip, attempts, window_start) VALUES (?, 1, ?)
       ON CONFLICT (ip) DO UPDATE SET
         attempts = CASE WHEN order_lookup_attempts.window_start < ? THEN 1 ELSE order_lookup_attempts.attempts + 1 END,
         window_start = CASE WHEN order_lookup_attempts.window_start < ? THEN excluded.window_start ELSE order_lookup_attempts.window_start END
       RETURNING attempts`,
    )
    .bind(ip, now.toISOString(), windowFloor, windowFloor)
    .first<{ attempts: number }>();
  return (row?.attempts ?? 1) <= LOOKUP_LIMIT;
}

export async function getOrderByReference(db: D1Database, reference: string) {
  return db
    .prepare("SELECT id, code, total_cents, payment_status, status FROM orders WHERE paystack_reference = ?")
    .bind(reference)
    .first<{ id: number; code: string; total_cents: number; payment_status: PaymentStatus; status: OrderStatus }>();
}

export interface AdminOrderFilter {
  date: string; // YYYY-MM-DD (SAST)
  status: "active" | "all" | OrderStatus;
  payment: "all" | PaymentMethod;
}

export async function listAdminOrders(db: D1Database, f: AdminOrderFilter): Promise<AdminOrder[]> {
  const { start, end } = sastDayBounds(f.date);
  // The kitchen queue ("active") also shows still-open orders from the previous 3 days
  // (e.g. pre-orders placed last night), oldest first.
  const from = f.status === "active" ? new Date(Date.parse(start) - 3 * 86400_000).toISOString() : start;
  const where = ["o.created_at >= ?", "o.created_at < ?"];
  const binds: (string | number)[] = [from, end];
  if (f.status === "active") where.push("o.status IN ('received', 'preparing', 'ready')");
  else if (f.status !== "all") (where.push("o.status = ?"), binds.push(f.status));
  if (f.payment !== "all") (where.push("o.payment_method = ?"), binds.push(f.payment));
  const order = f.status === "active" ? "ASC" : "DESC";
  const sql = `${ORDER_SELECT} WHERE ${where.join(" AND ")} ORDER BY o.created_at ${order} LIMIT 300`;
  const { results } = await db.prepare(sql).bind(...binds).all<OrderRow>();
  return results.map(toAdmin);
}

export async function getAdminOrder(db: D1Database, id: number): Promise<AdminOrder | null> {
  const row = await db.prepare(`${ORDER_SELECT} WHERE o.id = ?`).bind(id).first<OrderRow>();
  return row ? toAdmin(row) : null;
}

// ---------------------------------------------------------------------------
// Status transitions
// ---------------------------------------------------------------------------

export type TransitionResult = { ok: true; order: AdminOrder } | { ok: false; status: number; error: string };

export async function transitionOrder(db: D1Database, id: number, next: OrderStatus): Promise<TransitionResult> {
  const current = await getAdminOrder(db, id);
  if (!current) return { ok: false, status: 404, error: "Order not found." };

  const allowed = next === "cancelled" ? CANCELLABLE.includes(current.status) : NEXT_STATUS[current.status] === next;
  if (!allowed) return { ok: false, status: 409, error: `Can't move an order from ${current.status} to ${next}.` };
  if (current.status === "pending_payment" && next !== "cancelled")
    return { ok: false, status: 409, error: "This order hasn't been paid yet." };

  const ts = nowIso();
  // Cash is collected when the order is handed over.
  const markCashPaid = next === "completed" && current.paymentMethod === "cash" && current.paymentStatus === "pending_cash";
  const update = db
    .prepare(
      `UPDATE orders
          SET status = ?, updated_at = ?,
              payment_status = CASE WHEN ? THEN 'paid' ELSE payment_status END,
              paid_at = CASE WHEN ? THEN ? ELSE paid_at END
        WHERE id = ? AND status = ?`,
    )
    .bind(next, ts, markCashPaid ? 1 : 0, markCashPaid ? 1 : 0, ts, id, current.status);
  // Completed orders go into the sales book in the same transaction.
  const [r] = await db.batch(next === "completed" ? [update, orderSaleStatement(db, current, ts)] : [update]);
  if (r.meta.changes === 0) return { ok: false, status: 409, error: "Order was updated by someone else — refresh and try again." };
  const order = await getAdminOrder(db, id);
  return { ok: true, order: order! };
}

/** Idempotently marks a Paystack order paid. Returns true if this call changed it. */
export async function markPaystackPaid(db: D1Database, reference: string, paidAt: string): Promise<boolean> {
  const r = await db
    .prepare(
      `UPDATE orders
          SET payment_status = 'paid', paid_at = ?, updated_at = ?,
              status = CASE WHEN status = 'pending_payment' THEN 'received' ELSE status END
        WHERE paystack_reference = ? AND payment_method = 'paystack' AND payment_status <> 'paid'`,
    )
    .bind(paidAt, nowIso(), reference)
    .run();
  return r.meta.changes > 0;
}

export async function markPaystackFailed(db: D1Database, reference: string) {
  await db
    .prepare("UPDATE orders SET payment_status = 'failed', updated_at = ? WHERE paystack_reference = ? AND payment_status = 'unpaid'")
    .bind(nowIso(), reference)
    .run();
}

// ---------------------------------------------------------------------------
// Daily summary
// ---------------------------------------------------------------------------

export async function dailySummary(db: D1Database, date: string): Promise<DailySummary> {
  const { start, end } = sastDayBounds(date);
  const row = await db
    .prepare(
      `SELECT
         SUM(CASE WHEN status NOT IN ('pending_payment', 'cancelled') THEN 1 ELSE 0 END) AS total_orders,
         SUM(CASE WHEN status IN ('received', 'preparing', 'ready') THEN 1 ELSE 0 END) AS active_orders,
         SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_orders,
         SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_orders,
         SUM(CASE WHEN status = 'pending_payment' THEN 1 ELSE 0 END) AS awaiting_payment,
         SUM(CASE WHEN payment_method = 'paystack' AND payment_status = 'paid' AND status <> 'cancelled' THEN 1 ELSE 0 END) AS paystack_orders,
         SUM(CASE WHEN payment_method = 'paystack' AND payment_status = 'paid' AND status <> 'cancelled' THEN total_cents ELSE 0 END) AS paystack_revenue,
         SUM(CASE WHEN payment_method = 'cash' AND status <> 'cancelled' THEN 1 ELSE 0 END) AS cash_orders,
         SUM(CASE WHEN payment_method = 'cash' AND status <> 'cancelled' THEN total_cents ELSE 0 END) AS cash_total,
         SUM(CASE WHEN payment_method = 'cash' AND payment_status = 'paid' AND status <> 'cancelled' THEN total_cents ELSE 0 END) AS cash_collected
       FROM orders WHERE created_at >= ? AND created_at < ?`,
    )
    .bind(start, end)
    .first<Record<string, number | null>>();
  const n = (k: string) => Number(row?.[k] ?? 0);
  return {
    date,
    totalOrders: n("total_orders"),
    activeOrders: n("active_orders"),
    completedOrders: n("completed_orders"),
    cancelledOrders: n("cancelled_orders"),
    awaitingPayment: n("awaiting_payment"),
    paystackOrders: n("paystack_orders"),
    paystackRevenueCents: n("paystack_revenue"),
    cashOrders: n("cash_orders"),
    cashTotalCents: n("cash_total"),
    cashCollectedCents: n("cash_collected"),
  };
}
