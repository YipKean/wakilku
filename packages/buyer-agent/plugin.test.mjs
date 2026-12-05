import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { seedCatalogue, search, sellerContact } from "./catalogue.mjs";
import { createBuyerServer } from "./server.mjs";

const lookup = { query: "biskut", area: "Puchong", max_price_sen: 3000 };
const data = await seedCatalogue();
const product_id = data.products[0].id;
const contact = { product_id, channel: "instagram", buyer_request: "Instagram kedai ni?" };

test("Malay search respects price, location and public projections", () => {
  const [product] = search(data, lookup);
  assert.equal(product.name, "Matcha Cookies");
  assert.equal(product.price_minor, 2800);
  assert.equal(product.quantity_per_unit, 10);
  assert.equal(product.availability, "made_to_order");
  assert.doesNotMatch(JSON.stringify(product), /https?:|links|stock_count/);
  assert.deepEqual(search(data, { ...lookup, max_price_sen: 2799 }), []);
  assert.deepEqual(search(data, { ...lookup, area: "Cheras" }), []);
  assert.deepEqual(search(data, { ...lookup, query: "teh" }), []);
});

test("private shops and private products disappear from search and direct contact", () => {
  for (const field of ["products", "businesses"]) {
    const hidden = structuredClone(data);
    hidden[field][0].status = "draft";
    assert.deepEqual(search(hidden, lookup), []);
    assert.equal(sellerContact(hidden, contact).status, "unavailable");
  }
});

test("contact requires a matching request and configured demo destination", () => {
  for (const buyer_request of ["Ada stok?", "Nak beli", "No Instagram please", 'She said "Instagram kedai ni?"', "help", "Nak cakap dengan manusia"]) {
    assert.deepEqual(sellerContact(data, { ...contact, buyer_request }), { status: "clarification_needed" });
  }
  assert.equal(sellerContact(data, contact).simulated, true);
  assert.equal(sellerContact(data, { ...contact, channel: "human_support", buyer_request: "Nak cakap dengan manusia" }).url, "https://example.com/contact");
  const changed = structuredClone(data);
  changed.businesses[0].links.find(link => link.kind === "social").url = "https://example.com.evil.invalid/";
  assert.equal(sellerContact(changed, contact).status, "unavailable");
});

test("MCP client discovers the tools, sees withdrawal on the next call and receives safe errors", async t => {
  const snapshot = structuredClone(data);
  let unavailable = false;
  const server = createBuyerServer({ publicDemoUrl: "https://wakilku.example/demo", load: async () => {
    if (unavailable) throw new Error("private error detail");
    return snapshot;
  }, log() {} });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => server.close(resolve)));
  const endpoint = new URL(`http://127.0.0.1:${server.address().port}/mcp`);
  const client = new Client({ name: "rehearsal", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(endpoint));
  t.after(() => client.close());
  const tools = (await client.listTools()).tools;
  assert.deepEqual(tools.map(tool => tool.name).sort(), ["check_product_budget", "get_product_details", "get_seller_contact", "get_seller_profile", "recalculate_product_budget", "search_products"]);
  assert.ok(tools.every(tool => tool.annotations.readOnlyHint));
  const uri = "ui://wakilku/product-cards-v3.html";
  for (const tool of tools) {
    if (["search_products", "get_product_details", "check_product_budget"].includes(tool.name)) {
      assert.equal(tool._meta.ui.resourceUri, uri);
      assert.equal(tool._meta["openai/outputTemplate"], uri);
    } else {
      assert.equal(tool._meta?.ui?.resourceUri, undefined);
    }
  }
  assert.deepEqual(tools.find(tool => tool.name === "recalculate_product_budget")._meta.ui.visibility, ["app"]);
  const { resources } = await client.listResources();
  assert.ok(resources.some(r => r.uri === uri && r.mimeType === "text/html;profile=mcp-app"));
  const [widget] = (await client.readResource({ uri })).contents;
  assert.equal(widget.uri, uri);
  assert.equal(widget.mimeType, "text/html;profile=mcp-app");
  assert.match(widget.text, /<!doctype html>/i);
  assert.match(widget.text, /data:image\/png;base64,/);
  assert.doesNotMatch(widget.text, /__WAKILKU_ICON__/);
  const call = (name, args) => client.callTool({ name, arguments: args });
  const searchResult = await call("search_products", lookup);
  assert.equal(searchResult.structuredContent.products[0].product_id, product_id);
  assert.equal(searchResult.content[0].text, "Matcha Cookies from Ah Bakes (fictional) — RM28 per box of 10. Made to order.");
  assert.equal((await call("get_seller_contact", contact)).structuredContent.status, "available");
  assert.equal((await call("search_products", { query: "cookies", max_price_sen: -1 })).isError, true);
  const browse = (await call("search_products", { business_id: snapshot.businesses[0].id, availability: "in_stock" })).structuredContent.products;
  assert.ok(browse.length >= 2);
  assert.ok(browse.every(p => p.availability === "in_stock"));
  const details = (await call("get_product_details", { product_ids: browse.slice(0, 2).map(p => p.product_id) })).structuredContent.products;
  assert.deepEqual(details.map(p => p.name), browse.slice(0, 2).map(p => p.name));
  const budget = await call("check_product_budget", { product_id, quantity: 12, quantity_unit: "pieces", budget_sen: 5000 });
  assert.equal(budget.structuredContent.subtotal_sen, 5600);
  const fallback = new URL(budget.structuredContent.card_url);
  assert.equal(fallback.origin + fallback.pathname, "https://wakilku.example/demo");
  const args = JSON.parse(new URLSearchParams(fallback.hash.slice(1)).get("calculation"));
  assert.deepEqual(args, { product_id, quantity: 12, quantity_unit: "pieces", budget_sen: 5000 });
  assert.deepEqual(budget.structuredContent.budget_request, args);
  assert.equal(budget.structuredContent.products[0].product_id, product_id);
  assert.equal(budget.content[0].text, "2 packs (20 pieces) cost RM56 before delivery. That’s RM6 over budget. [Open your budget card](" + fallback.href + ")");
  const update = await call("recalculate_product_budget", { ...args, quantity: 1 });
  assert.equal(update.structuredContent.subtotal_sen, 2800);
  assert.equal(update.structuredContent.card_url, undefined);
  assert.equal(update.structuredContent.budget_request, undefined);
  const profile = (await call("get_seller_profile", { business_id: browse[0].business_id })).structuredContent;
  assert.equal(profile.delivery_terms, null);
  assert.equal(profile.service_area, "Puchong, Selangor");
  assert.ok(client.getServerVersion().icons[0].src.startsWith("data:image/png;base64,"));
  snapshot.products[0].status = "unpublished";
  assert.deepEqual((await call("search_products", lookup)).structuredContent.products, []);
  assert.equal((await call("get_seller_contact", contact)).structuredContent.status, "unavailable");
  unavailable = true;
  const failure = await call("search_products", lookup);
  assert.equal(failure.isError, true);
  assert.doesNotMatch(JSON.stringify(failure), /private error detail/);
  assert.equal((await fetch(endpoint, { method: "POST", headers: { origin: "https://untrusted.invalid" } })).status, 403);
});
