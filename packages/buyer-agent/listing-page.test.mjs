import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { seedCatalogue } from "./catalogue.mjs";
import { createBuyerServer } from "./server.mjs";

test("a listing shows its published seller's current links in order", async t => {
  const catalogue = await seedCatalogue();
  const shop = catalogue.businesses[0];
  const product = catalogue.products[0];
  const menu = { kind: "website", label: 'Menu <spring> & "summer"', url: "https://ahbakes.my/menu?a=1&b=2" };
  const contact = { kind: "contact", label: "Contact seller", url: "https://example.com/contact" };
  shop.links = [menu, contact, menu, { kind: "custom", label: "Incomplete", url: "" }];
  catalogue.businesses.unshift({ ...shop, id: "00000000-0000-4000-8000-000000000099",
    links: [{ ...menu, label: "Another shop" }] });
  const server = createBuyerServer({ load: async () => catalogue, log() {} });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => server.close(resolve)));
  const listing = `http://127.0.0.1:${server.address().port}/p/${product.id}`;
  const page = await fetch(listing);
  assert.equal(page.status, 200);
  const html = await page.text();
  const anchors = [...html.matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)];
  assert.deepEqual(anchors.map(([, url, label]) => [url, label]), [
    ["https://ahbakes.my/menu?a=1&amp;b=2", "Menu &lt;spring&gt; &amp; &quot;summer&quot;"],
    [contact.url, "Contact seller (unavailable)"],
  ]);
  shop.links = [];
  assert.doesNotMatch(await (await fetch(listing)).text(), /Seller links|<a /);
  shop.links = [menu];
  shop.status = "unpublished";
  const withdrawn = await fetch(listing);
  assert.equal(withdrawn.status, 404);
  assert.doesNotMatch(await withdrawn.text(), /ahbakes\.my/);
});
