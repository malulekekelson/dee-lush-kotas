-- "Find my order" by phone number: throttle lookups per IP so order codes can't be harvested.
CREATE TABLE IF NOT EXISTS order_lookup_attempts (
  ip           TEXT PRIMARY KEY,
  attempts     INTEGER NOT NULL DEFAULT 0,
  window_start TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_phone ON orders (customer_phone, created_at);
