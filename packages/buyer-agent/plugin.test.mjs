import assert from "node:assert/strict";
import sharp from "sharp";
import { once } from "node:events";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { seedCatalogue, search, sellerContact } from "./catalogue.mjs";
import { requestedAction } from "./contact-consent.mjs";
import { createBuyerServer } from "./server.mjs";

const lookup = { query: "biskut", area: "Puchong", max_price_sen: 3000 };
const data = await seedCatalogue();
const product_id = data.products[0].id;
const [seen] = search(data, lookup);
const contact = { product_id, seen_terms_version: seen.terms_version, channel: "instagram", buyer_request: "Instagram kedai ni?" };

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
    assert.equal(sellerContact(hidden, contact, "instagram").status, "unavailable");
  }
});

test("contact requires a matching request and configured demo destination", () => {
  for (const buyer_request of ["Ada stok?", "Nak beli", "No Instagram please", 'She said "Instagram kedai ni?"', "help", "Nak cakap dengan manusia"]) {
    assert.deepEqual(sellerContact(data, contact, requestedAction(buyer_request)), { status: "clarification_needed" });
  }
  assert.equal(sellerContact(data, contact, requestedAction(contact.buyer_request)).simulated, true);
  assert.equal(sellerContact(data, { ...contact, channel: "human_support" }, requestedAction("Nak cakap dengan manusia")).url, "https://example.com/contact");
  const changed = structuredClone(data);
  changed.businesses[0].links.find(link => link.kind === "social").url = "https://example.com.evil.invalid/";
  assert.equal(sellerContact(changed, contact, "instagram").status, "unavailable");
});

test("MCP client discovers the tools, sees withdrawal on the next call and receives safe errors", async t => {
  const snapshot = structuredClone(data);
  let unavailable = false;
  const server = createBuyerServer({ load: async () => {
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
  assert.deepEqual(tools.map(tool => tool.name).sort(), ["check_product_budget", "contact_seller_bot", "get_product_details", "get_seller_contact", "get_seller_profile", "recalculate_product_budget", "search_products", "select_product"]);
  for (const tool of tools) assert.equal(tool.annotations.readOnlyHint, tool.name !== "contact_seller_bot");
  const uri = "ui://wakilku/buyer-result-v7.html";
  for (const tool of tools) {
    const expected = { search_products: uri, contact_seller_bot: "ui://wakilku/confirm-enquiry-v1.html" }[tool.name];
    assert.equal(tool._meta?.ui?.resourceUri, expected);
    assert.equal(tool._meta?.["openai/outputTemplate"], expected);
  }
  const { resources } = await client.listResources();
  assert.ok(resources.some(r => r.uri === uri && r.mimeType === "text/html;profile=mcp-app"));
  const [widget] = (await client.readResource({ uri })).contents;
  const legacy = await client.readResource({ uri: "ui://wakilku/buyer-result-v3.html" });
  assert.equal(legacy.contents[0].text, widget.text);
  assert.equal((await client.readResource({uri:"ui://wakilku/buyer-result-v6.html"})).contents[0].text, widget.text);
  assert.equal(widget.uri, uri);
  assert.equal(widget.mimeType, "text/html;profile=mcp-app");
  assert.match(widget.text, /<!doctype html>/i);
  assert.doesNotMatch(widget.text, /Check my budget|recalculate_product_budget|<form\b/i);
  assert.doesNotMatch(widget.text, /<a\b/i);
  assert.deepEqual(tools.find(t => t.name === "recalculate_product_budget")._meta.ui.visibility, ["app"]);
  for (const route of ["/demo", "/demo/cards", "/demo/products", "/demo/budget"]) {
    assert.equal((await fetch(new URL(route, endpoint))).status, 404);
  }
  const call = (name, args, text) => client.callTool({ name, arguments: args,
    ...(text && { _meta: { "wakilku/buyer-turn": { product_id: args.product_id, seen_terms_version: args.seen_terms_version, text } } }) });
  const searchResult = await call("search_products", lookup);
  assert.equal(searchResult.structuredContent.products[0].product_id, product_id);
  assert.equal(searchResult.structuredContent.recommended_product_id, product_id);
  assert.match(searchResult.content[0].text, /Matcha Cookies from Ah Bakes — RM28 per box of 10\. Made to order\./);
  assert.equal(searchResult.structuredContent.next_action, undefined);
  const pick = p => call("select_product", { product_id: p.product_id, seen_terms_version: p.terms_version });
  assert.doesNotMatch(JSON.stringify(searchResult.structuredContent), /https?:|get_seller_contact|contact_seller_bot/);
  const picked = await pick(seen);
  assert.equal(picked.structuredContent.status, "selected");
  assert.equal(picked.structuredContent.links, undefined);
  assert.deepEqual(picked.content, [{ type: "text", text: picked.structuredContent.product_url }]);
  const listingUrl = picked.structuredContent.product_url;
  assert.equal(listingUrl, new URL("/p/" + product_id, endpoint).href);
  const listing = await fetch(listingUrl);
  assert.equal(listing.status, 200);
  assert.equal(listing.headers.get("cache-control"), "no-store");
  assert.match(await listing.text(), /RM28 per box of 10/);
  const filters = { query: "bakery", area: "Puchong", business_id: snapshot.businesses[0].id, max_price_sen: 3500 };
  const largePage = await call("search_products", { ...filters, limit: 20 });
  assert.equal(largePage.structuredContent.products.length, 3);
  const firstPage = await call("search_products", filters);
  const secondPage = await call("search_products", { ...filters, offset: firstPage.structuredContent.next_offset });
  const finalPage = await call("search_products", { ...filters, offset: secondPage.structuredContent.next_offset });
  assert.equal(finalPage.structuredContent.next_offset,null);
  const pages = [firstPage, secondPage, finalPage].flatMap(page => page.structuredContent.products.map(p => p.product_id));
  assert.deepEqual(pages, search(snapshot, filters).map(p => p.product_id));
  assert.equal(new Set(pages).size, 7);
  const laterChoice = await pick(secondPage.structuredContent.products[1]);
  assert.equal(laterChoice.structuredContent.product.product_id, pages[4]);
  const shopping = await call("search_products",{...filters, quantity:6, quantity_unit:"pieces", budget_sen:2500});
  assert.equal(shopping.structuredContent.products[0].name,"Dark Chocolate Brownies");
  assert.equal(shopping.structuredContent.products[0].quote.subtotal_sen,2400);
  assert.match(shopping.content[0].text,/RM24 before delivery/);
  assert.equal((await call("search_products",{quantity:6})).isError,true);
  async function fileOf(reply) {
    assert.deepEqual(reply.content.map(block => block.type), ["text", "image"]);
    const file = reply._meta["wakilku/attachment"];
    assert.equal(file.name, "product-list.png");
    assert.equal(file.mimeType, "image/png");
    const [read] = (await client.readResource({ uri: file.uri })).contents;
    assert.deepEqual([read.uri, read.mimeType], [file.uri, file.mimeType]);
    assert.equal(reply.content[1].data, read.blob);
    assert.equal(reply._meta["wakilku/listPreview"].data, read.blob);
    const bytes = Buffer.from(read.blob, "base64");
    assert.equal(bytes.length, file.size);
    const decoded = await sharp(bytes).metadata();
    assert.deepEqual([decoded.format, decoded.width, decoded.height, decoded.hasAlpha], ["png", 840, 70 + 156 * reply.structuredContent.products.length, true]);
    return file.uri;
  }
  await fileOf(shopping);
  const searchFile = await fileOf(searchResult);
  const detailsOnly = await call("get_product_details", { product_ids: [product_id] });
  assert.deepEqual(detailsOnly.content.map(b => b.type), ["text"]);
  snapshot.products[0].price_minor = 2700;
  assert.equal((await pick(seen)).structuredContent.status, "review_terms");
  await assert.rejects(client.readResource({ uri: searchFile }), /unavailable/i);
  const repriced = await call("get_product_details", { product_ids: [product_id] });
  assert.match(repriced.content[0].text, /RM27 per box/);
  assert.deepEqual(repriced.content.map(b => b.type), ["text"]);
  snapshot.products[0].price_minor = 2800;
  assert.equal((await call("get_seller_contact", contact, contact.buyer_request)).structuredContent.status, "available");
  assert.equal((await call("search_products", { query: "cookies", max_price_sen: -1 })).isError, true);
  const browse = (await call("search_products", { business_id: snapshot.businesses[0].id, availability: "in_stock" })).structuredContent.products;
  assert.ok(browse.length >= 2);
  assert.ok(browse.every(p => p.availability === "in_stock"));
  const details = (await call("get_product_details", { product_ids: browse.slice(0, 2).map(p => p.product_id) })).structuredContent.products;
  assert.deepEqual(details.map(p => p.name), browse.slice(0, 2).map(p => p.name));
  const budget = await call("check_product_budget", { product_id, quantity: 12, quantity_unit: "pieces", budget_sen: 5000 });
  assert.equal(budget.structuredContent.subtotal_sen, 5600);
  assert.deepEqual(budget.content, [{ type: "text", text: "RM56 before delivery." }]);
  const refresh = await call("recalculate_product_budget", { product_id, quantity: 3, quantity_unit: "packs" });
  assert.equal(refresh.structuredContent.subtotal_sen, 8400);
  assert.deepEqual(refresh.content.map(block => block.type), ["text"]);
  const generic = await call("get_product_details", { product_ids: [browse[0].product_id] });
  assert.deepEqual(generic.content.map(b => b.type), ["text"]);
  assert.doesNotMatch(JSON.stringify(budget), /https?:|card_url|budget_request/);
  const profile = (await call("get_seller_profile", { business_id: browse[0].business_id })).structuredContent;
  assert.equal(profile.delivery_terms, null);
  assert.equal(profile.service_area, "Puchong, Selangor");
  assert.ok(client.getServerVersion().icons[0].src.startsWith("data:image/png;base64,"));
  snapshot.products[0].status = "unpublished";
  assert.equal((await fetch(listingUrl)).status, 404);
  await assert.rejects(client.readResource({ uri: searchFile }), /unavailable/i);
  const withdrawn = await call("search_products", lookup);
  assert.deepEqual(withdrawn.structuredContent.products, []);
  assert.equal(withdrawn.structuredContent.next_action, undefined);
  assert.equal(withdrawn.content.some(block => block.type === "image"), false);
  assert.equal((await call("get_product_details", { product_ids: [product_id] })).content.some(block => block.type === "image"), false);
  assert.equal((await call("check_product_budget", { product_id, quantity: 1, quantity_unit: "packs" })).content.some(block => block.type === "image"), false);
  assert.deepEqual(withdrawn.content, [{type: "text", text: "No products match those filters."}]);
  assert.equal((await call("get_seller_contact", contact, contact.buyer_request)).structuredContent.status, "unavailable");
  unavailable = true;
  const failure = await call("search_products", lookup);
  assert.equal(failure.isError, true);
  assert.doesNotMatch(JSON.stringify(failure), /private error detail/);
  assert.equal((await fetch(endpoint, { method: "POST", headers: { origin: "https://untrusted.invalid" } })).status, 403);
});
