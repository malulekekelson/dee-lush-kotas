-- Dee-Lush Kota's — seed data (seed.sql)
-- Safe to re-run: every insert is INSERT OR IGNORE keyed on a unique column.

-- ---------------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO shop_settings (key, value) VALUES
  ('override_mode', 'auto'),             -- auto | open | closed | busy
  ('busy_message', 'We''re very busy right now — expect a longer wait.'),
  ('accept_preorders', '1'),             -- allow orders outside operating hours (prepared once we open)
  ('delivery_enabled', '1'),             -- delivery inside Molware Estate
  ('delivery_fee_cents', '0'),
  ('max_sauces', '2');

-- Monday – Friday 12:00 – 18:00, Saturday 09:00 – 19:00, Sunday 09:00 – 17:00 (Africa/Johannesburg)
INSERT OR IGNORE INTO operating_hours (day_of_week, open_time, close_time, is_closed) VALUES
  (0, '09:00', '17:00', 0),
  (1, '12:00', '18:00', 0),
  (2, '12:00', '18:00', 0),
  (3, '12:00', '18:00', 0),
  (4, '12:00', '18:00', 0),
  (5, '12:00', '18:00', 0),
  (6, '09:00', '19:00', 0);

-- ---------------------------------------------------------------------------
-- Categories
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO categories (id, name, sort_order) VALUES
  ('kotas',   'Kotas',   1),
  ('hotdogs', 'Hotdogs', 2),
  ('chips',   'Chips',   3);

-- ---------------------------------------------------------------------------
-- Ingredients
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO ingredients (name) VALUES
  ('Chips'), ('Polony'), ('Vienna'), ('Half Russian'), ('Full Russian'),
  ('Cheese'), ('Egg'), ('Hotdog'), ('Lettuce'), ('Tomato'), ('Atchaar'), ('Sauce');

-- ---------------------------------------------------------------------------
-- Sauces
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO sauces (name, sort_order) VALUES
  ('BBQ', 1), ('Sweet Chilli', 2), ('Peri-Peri', 3), ('Chip Sauce', 4), ('Mustard', 5);

-- ---------------------------------------------------------------------------
-- Menu items (prices in cents)
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO menu_items (slug, name, category_id, description, price_cents, sauces_enabled, extras_enabled, sort_order) VALUES
  ('polony-kota',              'Polony Kota',                'kotas',   'Chips, sauce, polony, lettuce, tomato and atchaar.',                                     2000, 1, 1, 1),
  ('vienna-kota',              'Vienna Kota',                'kotas',   'Chips, sauce, Vienna, lettuce, tomato and atchaar.',                                     2300, 1, 1, 2),
  ('cheesy-russian-kota',      'Cheesy Russian Kota',        'kotas',   'Chips, sauce, Vienna, half Russian, cheese, lettuce, tomato and atchaar.',               2800, 1, 1, 3),
  ('egg-kota',                 'Egg Kota',                   'kotas',   'Chips, sauce, Vienna, half Russian, egg, lettuce, tomato and atchaar.',                  2800, 1, 1, 4),
  ('full-russian-cheese-kota', 'Full Russian & Cheese Kota', 'kotas',   'Chips, sauce, Vienna, full Russian, cheese, lettuce, tomato and atchaar.',               3300, 1, 1, 5),
  ('ultimate-kota',            'Ultimate Kota',              'kotas',   'Chips, sauce, Vienna, full Russian, cheese, egg, lettuce, tomato and atchaar.',          3800, 1, 1, 6),
  ('hotdog-and-chips',         'Hotdog & Chips',             'hotdogs', 'A hotdog with a side of chips and your choice of sauce.',                                2500, 1, 0, 1),
  ('small-chips',              'Small Chips',                'chips',   'Small portion of golden chips with sauce.',                                              1200, 1, 0, 1),
  ('medium-chips',             'Medium Chips',               'chips',   'Medium portion of golden chips with sauce.',                                             2000, 1, 0, 2);

-- ---------------------------------------------------------------------------
-- Menu item ingredients
-- Core fillings (Chips, Polony, Vienna, Russians, Hotdog) are not removable;
-- salad, atchaar, sauce, cheese and egg can be toggled off by the customer.
-- ---------------------------------------------------------------------------
WITH x(slug, ing, removable, pos) AS (VALUES
  ('polony-kota', 'Chips', 0, 1),
  ('polony-kota', 'Polony', 0, 2),
  ('polony-kota', 'Lettuce', 1, 3),
  ('polony-kota', 'Tomato', 1, 4),
  ('polony-kota', 'Atchaar', 1, 5),
  ('polony-kota', 'Sauce', 1, 6),
  ('vienna-kota', 'Chips', 0, 1),
  ('vienna-kota', 'Vienna', 0, 2),
  ('vienna-kota', 'Lettuce', 1, 3),
  ('vienna-kota', 'Tomato', 1, 4),
  ('vienna-kota', 'Atchaar', 1, 5),
  ('vienna-kota', 'Sauce', 1, 6),
  ('cheesy-russian-kota', 'Chips', 0, 1),
  ('cheesy-russian-kota', 'Vienna', 0, 2),
  ('cheesy-russian-kota', 'Half Russian', 0, 3),
  ('cheesy-russian-kota', 'Cheese', 1, 4),
  ('cheesy-russian-kota', 'Lettuce', 1, 5),
  ('cheesy-russian-kota', 'Tomato', 1, 6),
  ('cheesy-russian-kota', 'Atchaar', 1, 7),
  ('cheesy-russian-kota', 'Sauce', 1, 8),
  ('egg-kota', 'Chips', 0, 1),
  ('egg-kota', 'Vienna', 0, 2),
  ('egg-kota', 'Half Russian', 0, 3),
  ('egg-kota', 'Egg', 1, 4),
  ('egg-kota', 'Lettuce', 1, 5),
  ('egg-kota', 'Tomato', 1, 6),
  ('egg-kota', 'Atchaar', 1, 7),
  ('egg-kota', 'Sauce', 1, 8),
  ('full-russian-cheese-kota', 'Chips', 0, 1),
  ('full-russian-cheese-kota', 'Vienna', 0, 2),
  ('full-russian-cheese-kota', 'Full Russian', 0, 3),
  ('full-russian-cheese-kota', 'Cheese', 1, 4),
  ('full-russian-cheese-kota', 'Lettuce', 1, 5),
  ('full-russian-cheese-kota', 'Tomato', 1, 6),
  ('full-russian-cheese-kota', 'Atchaar', 1, 7),
  ('full-russian-cheese-kota', 'Sauce', 1, 8),
  ('ultimate-kota', 'Chips', 0, 1),
  ('ultimate-kota', 'Vienna', 0, 2),
  ('ultimate-kota', 'Full Russian', 0, 3),
  ('ultimate-kota', 'Cheese', 1, 4),
  ('ultimate-kota', 'Egg', 1, 5),
  ('ultimate-kota', 'Lettuce', 1, 6),
  ('ultimate-kota', 'Tomato', 1, 7),
  ('ultimate-kota', 'Atchaar', 1, 8),
  ('ultimate-kota', 'Sauce', 1, 9),
  ('hotdog-and-chips', 'Hotdog', 0, 1),
  ('hotdog-and-chips', 'Chips', 0, 2),
  ('hotdog-and-chips', 'Sauce', 1, 3),
  ('small-chips', 'Chips', 0, 1),
  ('small-chips', 'Sauce', 1, 2),
  ('medium-chips', 'Chips', 0, 1),
  ('medium-chips', 'Sauce', 1, 2)
)
INSERT OR IGNORE INTO menu_item_ingredients (menu_item_id, ingredient_id, is_removable, sort_order)
SELECT m.id, i.id, x.removable, x.pos
FROM x
JOIN menu_items  m ON m.slug = x.slug
JOIN ingredients i ON i.name = x.ing;

-- ---------------------------------------------------------------------------
-- Paid add-ons (starter set — edit names/prices in the admin portal)
-- ---------------------------------------------------------------------------
WITH x(name, price, ing, pos) AS (VALUES
  ('Extra Cheese', 500, 'Cheese', 1),
  ('Extra Egg', 600, 'Egg', 2),
  ('Extra Vienna', 700, 'Vienna', 3),
  ('Extra Polony', 500, 'Polony', 4),
  ('Extra Chips', 600, 'Chips', 5),
  ('Extra Atchaar', 300, 'Atchaar', 6)
)
INSERT OR IGNORE INTO extras (name, price_cents, ingredient_id, sort_order)
SELECT x.name, x.price, i.id, x.pos
FROM x
LEFT JOIN ingredients i ON i.name = x.ing;
