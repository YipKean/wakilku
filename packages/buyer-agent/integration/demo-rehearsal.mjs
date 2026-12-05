import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

// Rehearse the presentation through its public MCP contract, using only reads.
const endpoint = new URL(process.env.WAKILKU_MCP_URL ?? "http://127.0.0.1:8787/mcp");
const fixture = JSON.parse(await readFile(new URL("../../../output/buyer-handoff/ah-bakes-published.json", import.meta.url), "utf8"));
const [shop] = fixture.businesses;
const cookies = fixture.products.find(p => p.name === "Matcha Cookies");
const client = new Client({ name: "wakilku-demo-rehearsal", version: "1" });
async function call(name, args, text) {
  const result = await client.callTool({ name, arguments: args,
    ...(text && { _meta: { "wakilku/buyer-turn": { ...args, text } } }) });
  assert.ok(!result.isError, name + " failed");
  return result;
}

try {
  await client.connect(new StreamableHTTPClientTransport(endpoint));
  const { tools } = await client.listTools();
  const browseTool = tools.find(t => t.name === "search_products");
  for (const field of ["quantity", "quantity_unit", "budget_sen", "strict_budget"]) {
    assert.ok(browseTool.inputSchema.properties[field], "Missing search field: " + field);
  }
  assert.match(browseTool.description, /inline PNG/i);
  assert.equal(browseTool._meta.ui.resourceUri, "ui://wakilku/buyer-result-v7.html");
  const [panel] = (await client.readResource({uri:browseTool._meta.ui.resourceUri})).contents;
  assert.match(panel.text, /ui\/notifications\/initialized/);
  const filters = {query: "matcha cookies", area: "Puchong"};
  const search = await call("search_products", filters);
  const shown = search.structuredContent.products;
  assert.ok(shown.length > 0 && shown.length <= 3);
  async function readPage(result) {
    assert.deepEqual(result.content.map(b => b.type), ["text", "image"]);
    const file = result._meta["wakilku/attachment"];
    assert.equal(file.name, "product-list.png");
    const [image] = (await client.readResource({uri:file.uri})).contents;
    assert.equal(image.mimeType, "image/png");
    assert.equal(image.blob, result.content[1].data);
    assert.equal(Buffer.from(image.blob, "base64").length, file.size);
  }
  await readPage(search);
  if (process.env.WAKILKU_SIX_COOKIE_DEMO === "1") {
    assert.equal(shown.length,3);
    assert.equal(search.structuredContent.next_offset,3);
    const next = await call("search_products",{...filters, offset:3});
    await readPage(next);
    assert.equal(next.structuredContent.products.length,3);
    assert.equal(next.structuredContent.next_offset,null);
    assert.equal(new Set([...shown,...next.structuredContent.products].map(p => p.product_id)).size,6);
    const second = next.structuredContent.products[1];
    const picked = await call("select_product",{product_id:second.product_id, seen_terms_version:second.terms_version});
    assert.deepEqual(picked.content,[{type:"text",text:picked.structuredContent.product_url}]);
    assert.equal(new URL(picked.content[0].text).pathname,"/p/"+second.product_id);
    const request = { ...filters, quantity: 12, quantity_unit: "pieces", budget_sen: 5000 };
    const fits = await call("search_products", request);
    await readPage(fits);
    const [best] = fits.structuredContent.products;
    assert.equal(best.product_id, fits.structuredContent.recommended_product_id);
    assert.equal(best.name, "Almond Matcha Cookies");
    assert.deepEqual(fits.structuredContent.products.map(p => p.quote.subtotal_sen), [3200, 3600, 4400]);
    const more = await call("search_products", { ...request, offset: fits.structuredContent.next_offset });
    assert.deepEqual(more.structuredContent.products.map(p => p.quote.subtotal_sen), [4800, 5200, 5600]);
    assert.equal(more.structuredContent.next_offset, null);
    const strict = await call("search_products", { ...request, budget_sen: 3200, strict_budget: true });
    assert.equal(strict.structuredContent.recommended_product_id, undefined);
    assert.equal(strict.structuredContent.products[0].quote.within_budget, false);
    console.log("12 pieces for RM50: Almond RM32, Sesame RM36, Crinkle RM44. Strictly under RM32: no fit.");
  }
  assert.doesNotMatch(JSON.stringify(search.structuredContent), /https?:\/\/|contact_seller_bot|get_seller_contact/);
  const choice = shown.find(p => p.product_id === cookies.id);
  assert.equal(choice?.business_id, shop.id);
  assert.equal(search.structuredContent.next_action, undefined);
  const budget = await call("check_product_budget", { product_id: choice.product_id,
    quantity: 12, quantity_unit: "pieces", budget_sen: 5000 });
  assert.equal(budget.structuredContent.subtotal_sen, Math.ceil(12 / cookies.quantity_per_unit) * cookies.price_minor);
  assert.deepEqual(budget.content,[{type:"text",text:"RM56 before delivery."}]);
  const selection = await call("select_product", { product_id: choice.product_id, seen_terms_version: choice.terms_version });
  const picked = selection.structuredContent;
  assert.deepEqual(selection.content,[{type:"text",text:picked.product_url}]);
  assert.equal(picked.status, "selected");
  assert.equal(new URL(picked.product_url).pathname, "/p/" + choice.product_id);
  const listing = await fetch(picked.product_url);
  assert.equal(listing.status, 200);
  const html = await listing.text();
  assert.equal(picked.links, undefined);
  const { links } = (await call("select_product", {product_id: choice.product_id, seen_terms_version: choice.terms_version}, "Show shop links")).structuredContent;
  for (const link of links) {
    assert.ok(html.includes('href="' + link.url.replaceAll("&", "&amp;") + '"'), "Missing listing link: " + link.label);
  }
  assert.deepEqual(links.map(({ kind, label, url }) => ({ kind, label, url })), shop.links);
  console.log(`${choice.seller} · ${choice.name} · RM${choice.price_minor / 100} per ${choice.unit} of ${choice.quantity_per_unit}`);
  console.log(budget.content[0].text);
  console.log(`Verified ${shown.length} product rows, one search image, plain total and product URL, ${links.length} selected-shop links, seller bot ${picked.seller_bot.status}.`);
} finally {
  await client.close();
}
