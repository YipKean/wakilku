import assert from "node:assert/strict";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { once } from "node:events";
import { seedCatalogue } from "./catalogue.mjs";
import { createBuyerServer } from "./server.mjs";

test("contact rechecks the latest published terms before releasing the requested demo link", async t => {
  const catalogue = await seedCatalogue();
  const server = createBuyerServer({ load: async () => catalogue, log() {} });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => server.close(resolve)));
  const client = new Client({ name: "contact-review", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${server.address().port}/mcp`)));
  t.after(() => client.close());
  const [shown] = (await client.callTool({ name: "search_products", arguments: { query: "biskut" } })).structuredContent.products;
  const request = { product_id: shown.product_id, channel: "instagram", buyer_request: "Instagram kedai ni?" };
  const contact = args => {
    const { buyer_request: text, ...choice } = { ...request, ...args };
    return client.callTool({ name: "get_seller_contact", arguments: choice,
      _meta: { "wakilku/buyer-turn": { ...choice, text } } });
  };
  assert.equal((await contact({})).structuredContent.status, "review_terms");

  const product = catalogue.products.find(p => p.id === shown.product_id);
  product.price_minor = 3100;
  product.quantity_per_unit = 8;
  const stale = await contact({ seen_terms_version: shown.terms_version });
  assert.equal(stale.structuredContent.status, "review_terms");
  assert.match(stale.content[0].text, /RM31 per box of 8/);
  assert.doesNotMatch(JSON.stringify(stale), /https?:/);
  const seen_terms_version = stale.structuredContent.listing.terms_version;
  assert.notEqual(seen_terms_version, shown.terms_version);
  assert.equal((await contact({ seen_terms_version, buyer_request: "Ada stok?" })).structuredContent.status, "clarification_needed");
  const confirmed = (await contact({ seen_terms_version })).structuredContent;
  assert.deepEqual(confirmed, { demo: true, status: "available", channel: "instagram", url: "https://example.com/ah-bakes/instagram", simulated: true });

  catalogue.businesses[0].service_area = "Kajang";
  assert.equal((await contact({ seen_terms_version })).structuredContent.status, "review_terms");
  product.status = "unpublished";
  assert.deepEqual((await contact({ seen_terms_version })).structuredContent, { demo: true, status: "unavailable" });
});
