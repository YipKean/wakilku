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
async function call(name, args) {
  const result = await client.callTool({ name, arguments: args });
  assert.ok(!result.isError, name + " failed");
  return result;
}

try {
  await client.connect(new StreamableHTTPClientTransport(endpoint));
  const { tools } = await client.listTools();
  const browseTool = tools.find(t => t.name === "search_products");
  const widget = await client.readResource({ uri: browseTool._meta.ui.resourceUri });
  assert.match(widget.contents[0].mimeType, /profile=mcp-app/);
  const search = await call("search_products", { query: "Find matcha cookies" });
  const shown = search.structuredContent.products;
  assert.ok(shown.length > 0 && shown.length <= 3);
  assert.doesNotMatch(JSON.stringify(shown), /https?:\/\//);
  const choice = shown.find(p => p.product_id === cookies.id);
  assert.equal(choice?.business_id, shop.id);
  const selection = { product_id: choice.product_id, seen_terms_version: choice.terms_version };
  const budget = await call("check_product_budget", { product_id: choice.product_id, quantity: 12, quantity_unit: "pieces", budget_sen: 5000 });
  assert.equal(budget.structuredContent.subtotal_sen, Math.ceil(12 / cookies.quantity_per_unit) * cookies.price_minor);
  for (const response of [search, budget]) {
    const jpeg = response.content.find(block => block.type === "image");
    const file = response.content.find(block => block.type === "resource_link");
    assert.equal(jpeg.mimeType, "image/jpeg");
    assert.equal((await client.readResource({ uri: file.uri })).contents[0].blob, jpeg.data);
  }
  const picked = (await call("select_product", selection)).structuredContent;
  assert.equal(picked.status, "selected");
  assert.deepEqual(picked.links.map(({ kind, label, url }) => ({ kind, label, url })), shop.links);
  console.log(`${choice.seller} · ${choice.name} · RM${choice.price_minor / 100} per ${choice.unit} of ${choice.quantity_per_unit}`);
  console.log(budget.content[0].text);
  console.log(`Verified search and budget pictures, ${picked.links.length} selected-shop links, seller bot ${picked.seller_bot.status}.`);
} finally {
  await client.close();
}
