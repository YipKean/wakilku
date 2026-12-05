import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

// This rehearsal creates a fictional, consented pickup enquiry in the local seller inbox.
export async function runBuyerJourney({ productId, query, area, pieces, budgetSen, requestId = randomUUID(),
  mcpUrl = "http://127.0.0.1:18877/mcp" }) {
  assert.ok(productId, "Pass the published demo product ID");
  const endpoint = new URL(mcpUrl);
  assert.ok(endpoint.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(endpoint.hostname),
    "The submission rehearsal requires a loopback MCP server");
  const client = new Client({ name: "wakilku-submission-buyer", version: "1" });
  async function call(name, args, buyerTurn) {
    const response = await client.callTool({ name, arguments: args,
      ...(buyerTurn && { _meta: { "wakilku/buyer-turn": buyerTurn } }) });
    assert.ok(!response.isError, name + " failed");
    return response.structuredContent;
  }
  try {
    await client.connect(new StreamableHTTPClientTransport(endpoint));
    const { tools } = await client.listTools();
    assert.equal(tools.find(tool => tool.name === "contact_seller_bot")?.annotations.readOnlyHint, false);
    let offset = 0, item;
    do {
      const page = await call("search_products", { ...(query && { query }), ...(area && { area }), offset });
      item = page.products.find(row => row.product_id === productId);
      if (page.next_offset !== null) assert.ok(page.next_offset > offset, "Invalid search cursor");
      offset = page.next_offset;
    } while (!item && offset !== null);
    assert.ok(item, "Published demo product missing from buyer search");
    const quantity = pieces ?? item.quantity_per_unit + 1;
    const quote = await call("check_product_budget", { product_id: productId, quantity, quantity_unit: "pieces",
      ...(budgetSen !== undefined && { budget_sen: budgetSen }) });
    const packs = Math.ceil(quantity / item.quantity_per_unit);
    assert.deepEqual([quote.pack_count, quote.pieces_supplied, quote.subtotal_sen],
      [packs, packs * item.quantity_per_unit, packs * item.price_minor]);
    if (budgetSen !== undefined) {
      assert.equal(quote.within_budget, quote.subtotal_sen <= budgetSen);
      assert.equal(quote.over_budget_sen, Math.max(0, quote.subtotal_sen - budgetSen));
    }
    const choice = { product_id: productId, seen_terms_version: item.terms_version };
    const selected = await call("select_product", choice);
    assert.equal(selected.status, "selected");
    assert.equal(selected.links, undefined);
    assert.equal(selected.seller_bot.status, "available");
    const productUrl = new URL(selected.product_url);
    assert.equal(productUrl.origin, endpoint.origin);
    assert.equal(productUrl.pathname, "/p/" + productId);
    const page = await fetch(productUrl, { redirect: "error", signal: AbortSignal.timeout(5000) });
    assert.equal(page.status, 200);
    assert.match(page.headers.get("content-type") ?? "", /^text\/html/);
    const enquiry = { ...choice, confirmed: true, topic: "pickup", request_id: requestId };
    const withoutConsent = await call("contact_seller_bot", enquiry, { ...choice, text: "Choose this product" });
    assert.equal(withoutConsent.status, "confirmation_required");
    const explicitRequest = { ...choice, text: "Ask the seller about pickup" };
    const receipt = await call("contact_seller_bot", enquiry, explicitRequest);
    assert.equal(receipt.status, "acknowledged");
    assert.equal(receipt.request_id, requestId);
    assert.equal(receipt.product_id, productId);
    const replay = await call("contact_seller_bot", enquiry, explicitRequest);
    assert.deepEqual(replay, receipt);
    return { request_id: requestId, product_id: productId, business_id: item.business_id, topic: receipt.topic,
      subtotal_sen: quote.subtotal_sen, product_url: productUrl.href };
  } finally {
    await client.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await runBuyerJourney({ mcpUrl: process.env.WAKILKU_MCP_URL,
    productId: process.env.WAKILKU_DEMO_PRODUCT_ID, query: process.env.WAKILKU_DEMO_QUERY,
    requestId: process.env.WAKILKU_DEMO_REQUEST_ID });
  console.log(JSON.stringify(result));
}
