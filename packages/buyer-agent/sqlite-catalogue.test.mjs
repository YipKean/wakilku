import assert from "node:assert/strict";
import { access, copyFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { readCatalogue, search, productDetails, sellerProfile, sellerContact } from "./catalogue.mjs";
import { sampleDatabase } from "./sqlite-catalogue.mjs";

const product = "22222222-2222-4222-8222-222222222222";
const shop = "11111111-1111-4111-8111-111111111111";

test("default source is the approved SQLite view, including when a rehearsal file exists", async () => {
  const current = await readCatalogue({});
  const [result] = search(current, { query: "biskut", area: "Puchong", max_price_sen: 2800 });
  assert.equal(current.products.length, 1);
  assert.equal(result.product_id, product);
  assert.equal(result.business_id, shop);
  assert.equal(result.price_minor, 2800);
  assert.equal(result.quantity_per_unit, 10);
  assert.equal(result.availability, "made_to_order");
  assert.equal(productDetails(current, { product_ids: [product] })[0].stock_quantity, null);
  assert.equal(sellerProfile(current, { business_id: shop }).delivery_terms, null);
  assert.deepEqual(sellerContact(current, { product_id: product, channel: "instagram", buyer_request: "Instagram?" }), { status: "unavailable" });
  assert.doesNotMatch(JSON.stringify(current), /3000|pending_review|ah-bakes\.example|source_url/);
  assert.deepEqual((await readCatalogue({ WAKILKU_SHOP_ID: "another-shop" })).products, []);
});

test("configured SQLite wins over rehearsal, rechecks withdrawals and never creates a missing file", async t => {
  const dir = await mkdtemp(join(tmpdir(), "wakilku-db-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "copy.sqlite");
  const env = { WAKILKU_CATALOGUE_DB: path, WAKILKU_REHEARSAL: "1" };
  await assert.rejects(readCatalogue(env));
  await assert.rejects(access(path), { code: "ENOENT" });
  await copyFile(sampleDatabase, path);
  const seller = new DatabaseSync(path);
  t.after(() => seller.close());
  assert.equal((await readCatalogue(env)).products[0].id, product);
  seller.prepare("UPDATE products SET status = 'unpublished' WHERE id = ?").run(product);
  assert.deepEqual(search(await readCatalogue(env), {}), []);
  seller.prepare("UPDATE products SET status = 'published', price_sen = 2950 WHERE id = ?").run(product);
  assert.equal(search(await readCatalogue(env), {})[0].price_minor, 2950);
  seller.prepare("UPDATE shops SET status = 'unpublished' WHERE id = ?").run(shop);
  const hidden = await readCatalogue(env);
  assert.deepEqual(productDetails(hidden, { product_ids: [product] }), [{ product_id: product, status: "unavailable" }]);
  assert.deepEqual(sellerProfile(hidden, { business_id: shop }), { status: "unavailable" });

  const json = join(dir, "catalogue.json");
  const exported = { businesses: [], products: [] };
  await writeFile(json, JSON.stringify(exported));
  assert.deepEqual(await readCatalogue({ ...env, WAKILKU_CATALOGUE_FILE: json }), exported);
});
