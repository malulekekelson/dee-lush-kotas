-- Spice options: an owner-managed list (like sauces) that customers can sprinkle on
-- items with spices_enabled = 1. Free, optional, up to `max_spices` per item.

CREATE TABLE IF NOT EXISTS spices (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  is_available INTEGER NOT NULL DEFAULT 1 CHECK (is_available IN (0, 1)),
  sort_order   INTEGER NOT NULL DEFAULT 0
);

ALTER TABLE menu_items ADD COLUMN spices_enabled INTEGER NOT NULL DEFAULT 1 CHECK (spices_enabled IN (0, 1));
ALTER TABLE order_items ADD COLUMN spices_json TEXT NOT NULL DEFAULT '[]';

-- Starter list — rename, switch off or delete in the admin portal (Stock tab).
INSERT OR IGNORE INTO spices (name, sort_order) VALUES
  ('Chip Spice', 1), ('Aromat', 2), ('Chilli', 3), ('Peri-Peri', 4), ('Salt & Vinegar', 5);

INSERT OR IGNORE INTO shop_settings (key, value) VALUES ('max_spices', '2');
