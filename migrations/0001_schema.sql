-- Dee-Lush Kota's — D1 schema (schema.sql)
-- Apply with: npx wrangler d1 migrations apply DB --local | --remote
-- Money is stored as integer cents (ZAR). Timestamps are ISO-8601 UTC strings.

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- Shop settings & hours
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS shop_settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- day_of_week: 0 = Sunday ... 6 = Saturday. Times are "HH:MM" in Africa/Johannesburg.
CREATE TABLE IF NOT EXISTS operating_hours (
  day_of_week INTEGER PRIMARY KEY CHECK (day_of_week BETWEEN 0 AND 6),
  open_time   TEXT    NOT NULL CHECK (open_time  GLOB '[0-2][0-9]:[0-5][0-9]'),
  close_time  TEXT    NOT NULL CHECK (close_time GLOB '[0-2][0-9]:[0-5][0-9]'),
  is_closed   INTEGER NOT NULL DEFAULT 0 CHECK (is_closed IN (0, 1))
);

-- ---------------------------------------------------------------------------
-- Menu
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
  id         TEXT PRIMARY KEY,               -- e.g. 'kotas'
  name       TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS menu_items (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  slug           TEXT    NOT NULL UNIQUE,
  name           TEXT    NOT NULL,
  category_id    TEXT    NOT NULL REFERENCES categories(id) ON UPDATE CASCADE,
  description    TEXT    NOT NULL DEFAULT '',
  price_cents    INTEGER NOT NULL CHECK (price_cents >= 0),
  image_key      TEXT,                        -- R2 object key, e.g. menu/3f2a....webp
  sauces_enabled INTEGER NOT NULL DEFAULT 1 CHECK (sauces_enabled IN (0, 1)),
  extras_enabled INTEGER NOT NULL DEFAULT 0 CHECK (extras_enabled IN (0, 1)),
  is_available   INTEGER NOT NULL DEFAULT 1 CHECK (is_available IN (0, 1)),
  sort_order     INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_menu_items_category ON menu_items (category_id, sort_order);

-- Global ingredient list. is_available = 0 means "Out of Order" across the whole menu.
CREATE TABLE IF NOT EXISTS ingredients (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  is_available INTEGER NOT NULL DEFAULT 1 CHECK (is_available IN (0, 1)),
  updated_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Standard ingredients of a menu item.
--   is_removable    : customer may toggle it off ("no atchaar").
--   is_out_of_order : out of order on THIS item only (e.g. Cheese on Cheesy Russian Kota).
CREATE TABLE IF NOT EXISTS menu_item_ingredients (
  menu_item_id    INTEGER NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  ingredient_id   INTEGER NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
  is_removable    INTEGER NOT NULL DEFAULT 1 CHECK (is_removable IN (0, 1)),
  is_out_of_order INTEGER NOT NULL DEFAULT 0 CHECK (is_out_of_order IN (0, 1)),
  sort_order      INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (menu_item_id, ingredient_id)
);
CREATE INDEX IF NOT EXISTS idx_mii_ingredient ON menu_item_ingredients (ingredient_id);

-- Selectable sauces (free choice on items with sauces_enabled = 1).
CREATE TABLE IF NOT EXISTS sauces (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  is_available INTEGER NOT NULL DEFAULT 1 CHECK (is_available IN (0, 1)),
  sort_order   INTEGER NOT NULL DEFAULT 0
);

-- Paid add-ons (offered on items with extras_enabled = 1).
-- If linked to an ingredient, the extra is unavailable whenever that ingredient is globally out of order.
CREATE TABLE IF NOT EXISTS extras (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  price_cents   INTEGER NOT NULL CHECK (price_cents >= 0),
  ingredient_id INTEGER REFERENCES ingredients(id) ON DELETE SET NULL,
  is_available  INTEGER NOT NULL DEFAULT 1 CHECK (is_available IN (0, 1)),
  sort_order    INTEGER NOT NULL DEFAULT 0
);

-- ---------------------------------------------------------------------------
-- Orders & payments
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS orders (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  code                  TEXT    NOT NULL UNIQUE,             -- public tracking code, e.g. DLK-7KQ2MX
  customer_name         TEXT    NOT NULL,
  customer_phone        TEXT    NOT NULL,
  customer_email        TEXT,
  fulfillment           TEXT    NOT NULL CHECK (fulfillment IN ('collection', 'delivery')),
  delivery_address      TEXT,                                -- unit / house number inside Molware Estate
  notes                 TEXT,
  is_preorder           INTEGER NOT NULL DEFAULT 0 CHECK (is_preorder IN (0, 1)),
  payment_method        TEXT    NOT NULL CHECK (payment_method IN ('paystack', 'cash')),
  payment_status        TEXT    NOT NULL CHECK (payment_status IN ('unpaid', 'pending_cash', 'paid', 'failed')),
  status                TEXT    NOT NULL CHECK (status IN ('pending_payment', 'received', 'preparing', 'ready', 'completed', 'cancelled')),
  subtotal_cents        INTEGER NOT NULL CHECK (subtotal_cents >= 0),
  delivery_fee_cents    INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee_cents >= 0),
  total_cents           INTEGER NOT NULL CHECK (total_cents >= 0),
  cash_change_for_cents INTEGER,                             -- "I'll pay with R200"
  paystack_reference    TEXT    UNIQUE,
  paystack_access_code  TEXT,
  paid_at               TEXT,
  created_at            TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at            TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders (created_at);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status, created_at);

CREATE TABLE IF NOT EXISTS order_items (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id         INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id     INTEGER REFERENCES menu_items(id) ON DELETE SET NULL,
  name             TEXT    NOT NULL,                         -- snapshot at time of order
  quantity         INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 50),
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  line_total_cents INTEGER NOT NULL CHECK (line_total_cents >= 0),
  sauces_json      TEXT    NOT NULL DEFAULT '[]',            -- ["BBQ","Mustard"]
  removed_json     TEXT    NOT NULL DEFAULT '[]',            -- ["Atchaar"]
  extras_json      TEXT    NOT NULL DEFAULT '[]',            -- [{"name":"Extra Cheese","price_cents":500}]
  notes            TEXT
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items (order_id);

-- One row per processed Paystack webhook event: duplicate deliveries are ignored.
CREATE TABLE IF NOT EXISTS paystack_events (
  event_key   TEXT PRIMARY KEY,                              -- "<event>:<transaction id>:<reference>"
  reference   TEXT,
  event       TEXT NOT NULL,
  received_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Brute-force protection for the admin login.
CREATE TABLE IF NOT EXISTS admin_login_attempts (
  ip           TEXT PRIMARY KEY,
  failures     INTEGER NOT NULL DEFAULT 0,
  window_start TEXT    NOT NULL
);
