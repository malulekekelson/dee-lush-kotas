-- Sales book: every sale (in person or from the website) and money spent, so the shop no longer
-- needs a paper book. Website orders are added automatically when they are marked Completed;
-- staff add in-person sales by hand. Every record can be edited or deleted.

CREATE TABLE IF NOT EXISTS sales (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  sold_at        TEXT    NOT NULL,                       -- when the sale happened (UTC ISO)
  source         TEXT    NOT NULL CHECK (source IN ('manual', 'order')),
  order_id       INTEGER UNIQUE REFERENCES orders (id) ON DELETE SET NULL,
  payment_method TEXT    NOT NULL CHECK (payment_method IN ('cash', 'card', 'eft', 'online', 'other')),
  items_json     TEXT    NOT NULL DEFAULT '[]',          -- [{ name, quantity, unitPriceCents }]
  total_cents    INTEGER NOT NULL CHECK (total_cents >= 0),
  customer_name  TEXT,
  note           TEXT,
  created_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_sales_sold_at ON sales (sold_at);

CREATE TABLE IF NOT EXISTS expenses (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  spent_at       TEXT    NOT NULL,
  description    TEXT    NOT NULL,
  amount_cents   INTEGER NOT NULL CHECK (amount_cents > 0),
  payment_method TEXT    NOT NULL CHECK (payment_method IN ('cash', 'card', 'eft', 'other')),
  note           TEXT,
  created_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_expenses_spent_at ON expenses (spent_at);

-- Bring website orders that were already completed into the book.
INSERT OR IGNORE INTO sales (sold_at, source, order_id, payment_method, items_json, total_cents, customer_name)
SELECT COALESCE(o.paid_at, o.updated_at), 'order', o.id,
       CASE WHEN o.payment_method = 'paystack' THEN 'online' ELSE 'cash' END,
       (SELECT json_group_array(json_object('name', i.name, 'quantity', i.quantity,
                                            'unitPriceCents', i.line_total_cents / i.quantity))
          FROM order_items i WHERE i.order_id = o.id),
       o.total_cents, o.customer_name
  FROM orders o
 WHERE o.status = 'completed';

-- Shop address and delivery area are now editable in the admin Shop tab.
INSERT OR IGNORE INTO shop_settings (key, value) VALUES ('shop_address', '6812 Molware Estate, Centurion');
INSERT OR IGNORE INTO shop_settings (key, value) VALUES ('delivery_area', 'Molware Estate');
