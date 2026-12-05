import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = dirname(fileURLToPath(import.meta.url));
const read = path => JSON.parse(readFileSync(join(root, path), 'utf8'));
const destination = resolve(process.argv[2] || join(root, 'wakilku.sqlite'));
const directory = mkdtempSync(join(dirname(destination), '.catalogue-build-'));
const temporary = join(directory, 'catalogue.sqlite');
const db = new DatabaseSync(temporary);
try {
  db.exec(`
    PRAGMA foreign_keys = ON;
    BEGIN;
    CREATE TABLE stores (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, storefront_url TEXT NOT NULL UNIQUE,
      locality TEXT, checked_on TEXT NOT NULL, currency TEXT NOT NULL CHECK(currency='MYR'),
      verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK(verification_status='unverified')
    ) STRICT;
    CREATE TABLE store_products (
      source_url TEXT PRIMARY KEY, store_id TEXT NOT NULL REFERENCES stores(id),
      name TEXT NOT NULL, sale_unit TEXT, price_sen INTEGER CHECK(price_sen >= 0),
      available INTEGER CHECK(available IN (0,1)), image_url TEXT
    ) STRICT;
    CREATE TABLE product_variants (
      product_url TEXT NOT NULL REFERENCES store_products(source_url), name TEXT NOT NULL,
      price_sen INTEGER NOT NULL CHECK(price_sen >= 0), available INTEGER CHECK(available IN (0,1)),
      source_variant_id TEXT, options_json TEXT CHECK(options_json IS NULL OR json_valid(options_json)), PRIMARY KEY(product_url, name)
    ) STRICT;
    CREATE TABLE store_links (
      store_id TEXT NOT NULL REFERENCES stores(id), position INTEGER NOT NULL,
      kind TEXT NOT NULL, label TEXT NOT NULL, url TEXT NOT NULL, source_url TEXT NOT NULL,
      PRIMARY KEY(store_id,position)
    ) STRICT;
    CREATE TABLE published_businesses (
      id TEXT PRIMARY KEY, profile TEXT NOT NULL CHECK(json_valid(profile) AND profile->>'status'='published' AND profile->>'id'=id)
    ) STRICT;
    CREATE TABLE published_products (
      id TEXT PRIMARY KEY, shop_id TEXT NOT NULL REFERENCES published_businesses(id),
      product TEXT NOT NULL CHECK(json_valid(product) AND product->>'status'='published' AND product->>'id'=id AND product->>'business_id'=shop_id)
    ) STRICT;
    CREATE VIEW published_catalogue AS
      SELECT p.shop_id, b.profile->>'name' AS shop_name, b.profile->>'service_area' AS locality,
             p.id AS product_id, p.product->>'name' AS name, p.product->>'price_minor' AS price_sen,
             p.product->>'currency' AS currency, p.product->>'unit' AS unit,
             p.product->>'quantity_per_unit' AS quantity_per_unit,
             p.product->>'availability' AS availability, p.product->>'stock_quantity' AS stock_quantity
      FROM published_products p JOIN published_businesses b ON b.id=p.shop_id;
    CREATE VIEW published_links AS
      SELECT b.id AS shop_id, j.key AS position, j.value->>'label' AS label,
             j.value->>'kind' AS kind, j.value->>'url' AS url
      FROM published_businesses b, json_each(b.profile,'$.links') j;
  `);
  const store = db.prepare('INSERT INTO stores(id,name,storefront_url,locality,checked_on,currency) VALUES(?,?,?,?,?,?)');
  const product = db.prepare('INSERT INTO store_products VALUES(?,?,?,?,?,?,?)');
  const variant = db.prepare('INSERT INTO product_variants VALUES(?,?,?,?,?,?)');
  const link = db.prepare('INSERT INTO store_links VALUES(?,?,?,?,?,?)');
  const batches = ['food', 'retail', 'storefront-scrape'];
  const records = [{ dataset_id: 'lavaa', observation: read('seller-sources/lavaa.json') },
    ...batches.flatMap(batch => read('seller-sources/' + batch + '-stores.json'))];
  for (const { dataset_id, observation: o } of records) {
    assert.equal(o.wakilku_seller_confirmation, null);
    store.run(dataset_id, o.storefront_name, o.storefront_url, o.locality_as_listed, o.source_checked_on, o.currency);
    for (const p of o.products) {
      product.run(p.source_url, dataset_id, p.name, p.source_unit, p.price_minor ?? null,
        p.available == null ? null : Number(p.available), p.image_url ?? null);
      for (const v of p.variants ?? []) {
        variant.run(p.source_url, v.name, v.price_minor, v.available == null ? null : Number(v.available),
          v.source_variant_id ?? null, v.options ? JSON.stringify(v.options) : null);
      }
    }
  }
  for (const batch of batches) {
    for (const row of read('seller-sources/' + batch + '-links.json')) {
      row.links.forEach((l, position) => link.run(row.dataset_id, position, l.kind, l.label, l.url, row.source_url));
    }
  }
  const snapshot = read('../../output/buyer-handoff/ah-bakes-published.json');
  const business = db.prepare('INSERT INTO published_businesses VALUES(?,?)');
  const listing = db.prepare('INSERT INTO published_products VALUES(?,?,?)');
  for (const b of snapshot.businesses) business.run(b.id, JSON.stringify(b));
  for (const p of snapshot.products) listing.run(p.id, p.business_id, JSON.stringify(p));
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  db.exec('COMMIT');
  db.close();
  renameSync(temporary, destination);
  console.log(destination);
} finally {
  if (db.isOpen) db.close();
  rmSync(directory, { recursive: true, force: true });
}
