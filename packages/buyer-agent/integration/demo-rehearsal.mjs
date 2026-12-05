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
  const widget = await client.readResource({ uri: browseTool._meta.ui.resourceUri });
  assert.match(widget.contents[0].mimeType, /profile=mcp-app/);
  const search = await call("search_products", { query: "Find matcha cookies" });
  const shown = search.structuredContent.products;
  assert.ok(shown.length > 0 && shown.length <= 3);
  assert.doesNotMatch(JSON.stringify(search.structuredContent), /https?:\/\/|contact_seller_bot|get_seller_contact/);
  const choice = shown.find(p => p.product_id === cookies.id);
  assert.equal(choice?.business_id, shop.id);
  const next = search.structuredContent.next_action;
  assert.equal(next.type, "single_select");
  assert.deepEqual(next.choices.filter(option => option.tool === "select_product").map(option => option.arguments),
    shown.map(p => ({ product_id: p.product_id, seen_terms_version: p.terms_version })));
  const selection = next.choices.find(option => option.tool === "select_product" && option.arguments.product_id === choice.product_id);
  const check = next.choices.find(option => option.tool === "check_product_budget");
  if (shown.length === 1) {
    assert.equal(check.label, "Check my budget");
    assert.deepEqual(check.arguments, { product_id: choice.product_id });
    assert.deepEqual(check.collect_if_missing, ["quantity", "quantity_unit", "budget_sen"]);
  } else {
    assert.equal(check, undefined);
  }
  const budget = await call("check_product_budget", { ...(check?.arguments ?? { product_id: choice.product_id }),
    quantity: 12, quantity_unit: "pieces", budget_sen: 5000 });
  assert.equal(budget.structuredContent.subtotal_sen, Math.ceil(12 / cookies.quantity_per_unit) * cookies.price_minor);
  for (const response of [search, budget]) {
    const jpeg = response.content.find(block => block.type === "image");
    const file = response.content.find(block => block.type === "resource_link");
    assert.equal(jpeg.mimeType, "image/jpeg");
    assert.equal((await client.readResource({ uri: file.uri })).contents[0].blob, jpeg.data);
  }
  const picked = (await call(selection.tool, selection.arguments)).structuredContent;
  assert.equal(picked.status, "selected");
  assert.equal(picked.links, undefined);
  const { links } = (await call(selection.tool, selection.arguments, "Show shop links")).structuredContent;
  assert.deepEqual(links.map(({ kind, label, url }) => ({ kind, label, url })), shop.links);
  console.log(`${choice.seller} · ${choice.name} · RM${choice.price_minor / 100} per ${choice.unit} of ${choice.quantity_per_unit}`);
  console.log(budget.content[0].text);
  console.log(`Verified ${next.choices.length} search choices, search and budget pictures, ${links.length} selected-shop links, seller bot ${picked.seller_bot.status}.`);
} finally {
  await client.close();
}
