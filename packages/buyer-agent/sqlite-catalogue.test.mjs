import assert from "node:assert/strict";
import { access, copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { readCatalogue, search, productDetails, sellerProfile, sellerContact } from "./catalogue.mjs";
import { sampleDatabase } from "./sqlite-catalogue.mjs";
import { pictureResult } from "./picture-card.mjs";
import { buyerReply } from "./replies.mjs";

const product = "22222222-2222-4222-8222-222222222222";
const shop = "11111111-1111-4111-8111-111111111111";
const portable = fileURLToPath(new URL("../../assets/catalogue-library/wakilku.sqlite", import.meta.url));
const handoff = new URL("../../output/buyer-handoff/ah-bakes-published.json", import.meta.url);
const publishedShop = "00000000-0000-4000-8000-000000000001";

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

test("portable SQLite reproduces the complete approved JSON and the same buyer card bytes", async () => {
  const json = JSON.parse(await readFile(handoff, "utf8"));
  const current = await readCatalogue({ WAKILKU_CATALOGUE_DB: portable, WAKILKU_SHOP_ID: publishedShop });
  assert.deepEqual(current, json);

  const args = { query: "matcha" };
  async function card(catalogue) {
    const result = { demo: true, products: search(catalogue, args) };
    return pictureResult(result, args, buyerReply(result), catalogue);
  }
  const expected = await card(json);
  assert.ok(expected.content.some(block => block.type === "image" && block.mimeType === "image/jpeg"));
  assert.deepEqual(await card(current), expected);
});

test("portable SQLite scopes the shop, validates the public DTO and rechecks withdrawals", async t => {
  const dir = await mkdtemp(join(tmpdir(), "wakilku-portable-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "snapshot.sqlite");
  await copyFile(portable, path);
  const env = { WAKILKU_CATALOGUE_DB: path, WAKILKU_SHOP_ID: publishedShop };
  const empty = { businesses: [], products: [] };
  assert.deepEqual(await readCatalogue({ ...env, WAKILKU_SHOP_ID: shop }), empty);
  const before = await readCatalogue(env);
  const item = before.products[0];
  const db = new DatabaseSync(path);
  t.after(() => db.close());
  db.prepare("UPDATE published_products SET product = json_set(product, '$.private_note', 'hidden') WHERE id = ?").run(item.id);
  await assert.rejects(readCatalogue(env), /invalid_public_catalogue/);
  db.prepare("DELETE FROM published_products WHERE id = ?").run(item.id);
  const withdrawn = await readCatalogue(env);
  assert.deepEqual(withdrawn, { businesses: before.businesses, products: [] });
  assert.deepEqual(productDetails(withdrawn, { product_ids: [item.id] }), [{ product_id: item.id, status: "unavailable" }]);
  db.prepare("DELETE FROM published_businesses WHERE id = ?").run(publishedShop);
  assert.deepEqual(await readCatalogue(env), empty);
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
