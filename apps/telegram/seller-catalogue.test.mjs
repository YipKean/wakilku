import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { publishedCatalogueText } from "./seller-catalogue.mjs";

async function fixture(name) {
  return JSON.parse(await readFile(new URL("../../agamennon-codex/contracts/fixtures/" + name + ".json", import.meta.url)));
}

const shop = await fixture("business");
const product = await fixture("product");
const config = { origin: "http://127.0.0.1:8790", shopId: shop.id };
const data = products => ({ businesses: [shop], products });
const reply = snapshot => () => Response.json({ success: true, data: snapshot });

test("fetches only the public shop view and renders the confirmed price and pack", async () => {
  let calls = 0;
  const text = await publishedCatalogueText(config, (url, init) => {
    calls++;
    assert.equal(url, config.origin + "/v1/public/businesses/" + shop.id + "/catalogue");
    assert.equal(init.method, "GET");
    assert.equal(init.redirect, "error");
    assert.equal(init.headers, undefined);
    return reply(data([product]))();
  });
  assert.equal(calls, 1);
  assert.match(text, /Matcha Cookies — RM28\.00 per box · quantity per unit 10/);
});

test("empty, unavailable, private and cross-shop data stay distinct", async () => {
  assert.match(await publishedCatalogueText(config, reply({ businesses: [], products: [] })), /No published listings/);
  await assert.rejects(publishedCatalogueText(config, () => new Response(null, { status: 503 })));
  await assert.rejects(publishedCatalogueText(config, reply(data([{ ...product, status: "unpublished" }]))));
  await assert.rejects(publishedCatalogueText(config, reply({ businesses: [{ ...shop, id: product.id }], products: [] })));
});

test("a large catalogue can be read in full without exceeding Telegram's message limit", async () => {
  const products = Array.from({ length: 10 }, (_, i) => ({ ...product, name: "Listing " + (i + 1) }));
  const read = reply(data(products));
  const first = await publishedCatalogueText(config, read);
  assert.match(first, /Page 1 of 2\nMore listings · \/catalogue 2/);
  assert.ok(first.length <= 4096);
  const second = await publishedCatalogueText({ ...config, page: 2 }, read);
  assert.match(second, /Listing 10 — RM28\.00/);
  assert.doesNotMatch(second, /Listing 1 —/);
  assert.match(await publishedCatalogueText({ ...config, page: 3 }, read), /no longer available/);
});
