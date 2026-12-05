import assert from "node:assert/strict";
import { mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { productDetails, readCatalogue, search, sellerProfile } from "./catalogue.mjs";

test("seller export replaces the rehearsal data and every buyer lookup reads its current revision", async t => {
  const dir = await mkdtemp(join(tmpdir(), "wakilku-export-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "catalogue.json");
  const previous = process.env.WAKILKU_CATALOGUE_FILE;
  process.env.WAKILKU_CATALOGUE_FILE = path;
  t.after(() => {
    if (previous === undefined) delete process.env.WAKILKU_CATALOGUE_FILE;
    else process.env.WAKILKU_CATALOGUE_FILE = previous;
  });

  await assert.rejects(readCatalogue(), { code: "ENOENT" });
  const fixtures = new URL("../../agamennon-codex/contracts/fixtures/", import.meta.url);
  const [business, product] = await Promise.all(["business.json", "product.json"].map(async file =>
    JSON.parse(await readFile(new URL(file, fixtures), "utf8"))
  ));
  async function publish() {
    await writeFile(path + ".next", JSON.stringify({ businesses: [business], products: [product] }));
    await rename(path + ".next", path);
  }

  await publish();
  const first = await readCatalogue();
  assert.deepEqual(search(first, {}).map(row => row.product_id), [product.id]);
  assert.equal(sellerProfile(first, { business_id: business.id }).delivery_terms, null);

  product.price_minor = 2950;
  business.delivery_terms = "RM5 within Puchong.";
  await publish();
  const current = await readCatalogue();
  assert.equal(productDetails(current, { product_ids: [product.id] })[0].price_minor, 2950);
  assert.equal(sellerProfile(current, { business_id: business.id }).delivery_terms, business.delivery_terms);
  assert.deepEqual(search(current, { max_price_sen: 2800 }), []);

  business.status = "unpublished";
  await publish();
  const withdrawn = await readCatalogue();
  assert.deepEqual(search(withdrawn, {}), []);
  assert.deepEqual(productDetails(withdrawn, { product_ids: [product.id] }), [{ product_id: product.id, status: "unavailable" }]);

  await writeFile(path, "{");
  await assert.rejects(readCatalogue(), SyntaxError);
});
