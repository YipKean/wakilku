PRAGMA foreign_keys = ON;
BEGIN;

CREATE TABLE shops (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  locality TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('published', 'unpublished'))
);

CREATE TABLE products (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  name TEXT NOT NULL,
  price_sen INTEGER NOT NULL CHECK (typeof(price_sen) = 'integer' AND price_sen >= 0),
  currency TEXT NOT NULL CHECK (currency = 'MYR'),
  unit TEXT NOT NULL,
  quantity_per_unit INTEGER NOT NULL CHECK (typeof(quantity_per_unit) = 'integer' AND quantity_per_unit > 0),
  availability TEXT NOT NULL,
  stock_quantity INTEGER CHECK (stock_quantity IS NULL OR (typeof(stock_quantity) = 'integer' AND stock_quantity >= 0)),
  status TEXT NOT NULL CHECK (status IN ('draft', 'published', 'unpublished')),
  revision INTEGER NOT NULL CHECK (revision > 0),
  approved_at TEXT NOT NULL
);

CREATE TABLE private_import_revisions (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  revision INTEGER NOT NULL CHECK (revision > 0),
  status TEXT NOT NULL CHECK (status = 'pending_review'),
  proposed_price_sen INTEGER NOT NULL CHECK (typeof(proposed_price_sen) = 'integer' AND proposed_price_sen >= 0),
  currency TEXT NOT NULL CHECK (currency = 'MYR'),
  source_url TEXT NOT NULL,
  source_item_key TEXT NOT NULL,
  observed_at TEXT NOT NULL,
  extraction_method TEXT NOT NULL,
  price_evidence TEXT NOT NULL,
  UNIQUE(product_id, revision)
);

CREATE VIEW published_catalogue AS
SELECT p.id AS product_id, p.shop_id, s.name AS shop_name, s.locality,
       p.name, p.price_sen, p.currency, p.unit, p.quantity_per_unit,
       p.availability, p.stock_quantity, p.revision
FROM products AS p
JOIN shops AS s ON s.id = p.shop_id
WHERE p.status = 'published' AND s.status = 'published';

INSERT INTO shops VALUES (
  '11111111-1111-4111-8111-111111111111', 'Ah Bakes', 'Puchong', 'published'
);
INSERT INTO products VALUES (
  '22222222-2222-4222-8222-222222222222',
  '11111111-1111-4111-8111-111111111111',
  'Matcha Cookies', 2800, 'MYR', 'box', 10, 'made_to_order', NULL,
  'published', 1, '2026-12-05T10:00:00.000Z'
);
INSERT INTO private_import_revisions VALUES (
  '33333333-3333-4333-8333-333333333333',
  '22222222-2222-4222-8222-222222222222',
  2, 'pending_review', 3000, 'MYR',
  'https://ah-bakes.example/',
  'id:https://ah-bakes.example/products/matcha-cookies',
  '2026-12-05T11:00:00.000Z', 'json-ld',
  'Fictional offline fixture revision: Offer.price = "30.00"; Offer.priceCurrency = "MYR". No live fetch.'
);
COMMIT;
