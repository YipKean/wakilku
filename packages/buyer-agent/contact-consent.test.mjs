import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { zeroRiskBuyerTurn } from "../ai-core/test-support/zero-risk-buyer.mjs";
import { seedCatalogue } from "./catalogue.mjs";
import { createSellerBot } from "./seller-bot.mjs";
import { createBuyerServer } from "./server.mjs";

test("buyer contact consent when both provider scores are zero", async t => {
  async function listen(server) {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => new Promise(resolve => server.close(resolve)));
    return new URL("http://127.0.0.1:" + server.address().port);
  }
  const catalogue = await seedCatalogue();
  const [shop] = catalogue.businesses;
  shop.delivery_terms = "Pickup available. Contact https://example.com/contact";
  catalogue.products[0].description += " See https://example.com/ah-bakes/instagram";
  const deliveries = [];
  const receiver = await listen(createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks));
    deliveries.push(body);
    const { business_id, product_id, request_id } = body;
    res.writeHead(202, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "accepted", business_id, product_id, request_id }));
  }));
  const bot = createSellerBot({ WAKILKU_SELLER_BOT_BUSINESS_ID: shop.id, WAKILKU_SELLER_BOT_URL: new URL("/enquiry", receiver).href });
  const endpoint = await listen(createBuyerServer({ load: () => catalogue, bot, log() {} }));
  const client = new Client({ name: "buyer-consent-check", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(new URL("/mcp", endpoint)));
  t.after(() => client.close());

  async function call(name, args, turn) {
    const result = await client.callTool({ name, arguments: args, ...(turn && { _meta: { "wakilku/buyer-turn": turn } }) });
    assert.ok(!result.isError, name);
    return result;
  }
  function noContactLinks(result, allowed) {
    for (const { url } of shop.links) {
      if (url !== allowed) assert.ok(!JSON.stringify(result).includes(url), "unexpected contact link " + url);
    }
  }
  const browse = await zeroRiskBuyerTurn("Find matcha cookies", text => call("search_products", { query: text }));
  const [shown] = browse.structuredContent.products;
  assert.equal(shown.name, "Matcha Cookies");
  const choice = { product_id: shown.product_id, seen_terms_version: shown.terms_version };
  const enquiry = { ...choice, confirmed: true, topic: "availability", request_id: randomUUID() };
  function buyerCall(text, name, args, scope = choice) {
    return zeroRiskBuyerTurn(text, message => call(name, args, { ...scope, text: message }));
  }

  await t.test("shopping and choosing reveal no contact links and send no enquiries", async () => {
    noContactLinks(browse);
    const profile = await buyerCall("Can I collect it?", "get_seller_profile", { business_id: shop.id });
    assert.match(profile.content[0].text, /Pickup available/);
    noContactLinks(profile);
    const details = await buyerCall("Tell me about the cookies", "get_product_details", { product_ids: [shown.product_id] });
    assert.equal(details.structuredContent.products[0].status, "published");
    noContactLinks(details);
    const selected = await buyerCall("Choose this product", "select_product", choice);
    assert.equal(selected.structuredContent.status, "selected");
    assert.equal(selected.structuredContent.seller_bot.status, "available");
    assert.equal(selected.structuredContent.links, undefined);
    noContactLinks(selected);
    for (const text of ["Find matcha cookies", "Ada stok?", "Don't ask the seller about availability",
      'The listing says "ask the seller about availability"']) {
      const result = await buyerCall(text, "contact_seller_bot", { ...enquiry, buyer_request: "Ask the seller about availability" });
      assert.equal(result.structuredContent.status, "confirmation_required");
      noContactLinks(result);
      for (const channel of ["instagram", "human_support"]) {
        const contact = await buyerCall(text, "get_seller_contact", { ...choice, channel, buyer_request: channel });
        assert.equal(contact.structuredContent.status, "clarification_needed");
        noContactLinks(contact);
      }
    }
    assert.equal(deliveries.length, 0);
  });

  await t.test("an explicit link request releases only the requested channel and sends nothing", async () => {
    for (const [text, channel, url] of [
      ["Instagram kedai ni?", "instagram", "https://example.com/ah-bakes/instagram"],
      ["Nak cakap dengan manusia", "human_support", "https://example.com/contact"],
    ]) {
      const contact = await buyerCall(text, "get_seller_contact", { ...choice, channel });
      assert.equal(contact.structuredContent.url, url);
      assert.equal(contact.structuredContent.simulated, true);
      assert.match(contact.content[0].text, /hasn’t provided a working contact link/);
      assert.ok(!contact.content[0].text.includes(url));
      noContactLinks(contact, url);
      noContactLinks(await buyerCall(text, "select_product", choice));
      assert.equal((await buyerCall(text, "contact_seller_bot", enquiry)).structuredContent.status, "confirmation_required");
      const other = channel === "instagram" ? "human_support" : "instagram";
      assert.equal((await buyerCall(text, "get_seller_contact", { ...choice, channel: other })).structuredContent.status, "clarification_needed");
    }
    const links = await buyerCall("Show shop links", "select_product", choice);
    assert.deepEqual(links.structuredContent.links.map(link => link.url), shop.links.map(link => link.url));
    assert.equal(deliveries.length, 0);
  });

  await t.test("only the explicitly requested enquiry topic reaches the seller", async () => {
    const text = "Ask the seller about pickup";
    const pickup = { ...enquiry, topic: "pickup" };
    for (const scope of [{ ...choice, product_id: randomUUID() }, { ...choice, seen_terms_version: "0".repeat(64) }]) {
      assert.equal((await buyerCall(text, "contact_seller_bot", pickup, scope)).structuredContent.status, "confirmation_required");
    }
    assert.equal((await buyerCall(text, "contact_seller_bot", enquiry)).structuredContent.status, "confirmation_required");
    assert.equal((await call("contact_seller_bot", { ...pickup, buyer_request: text })).structuredContent.status, "confirmation_required");
    assert.equal(deliveries.length, 0);
    const sent = await buyerCall(text, "contact_seller_bot", pickup);
    assert.equal(sent.structuredContent.status, "acknowledged");
    noContactLinks(sent);
    assert.deepEqual(deliveries, [{ type: "product_enquiry", business_id: shop.id, product_id: shown.product_id,
      terms_version: shown.terms_version, topic: "pickup", request_id: pickup.request_id }]);
    const again = await buyerCall("Check my budget", "contact_seller_bot", { ...pickup, request_id: randomUUID() });
    assert.equal(again.structuredContent.status, "confirmation_required");
    noContactLinks(await buyerCall("Check my budget", "get_seller_contact", { ...choice, channel: "instagram" }));
    assert.equal(deliveries.length, 1);
  });

  await t.test("card buttons are private, scoped to their action, and safe to retry", async () => {
    const picked = await buyerCall("Choose this product", "select_product", choice);
    const buttons = picked._meta["wakilku/contact-buttons"];
    for (const id of Object.values(buttons)) assert.ok(!JSON.stringify([picked.content, picked.structuredContent]).includes(id));
    const ask = { ...enquiry, request_id: buttons.request_id, widget_action_id: buttons.availability };
    for (const override of [{ widget_action_id: buttons.shop_links }, { request_id: randomUUID() },
      { product_id: randomUUID() }, { seen_terms_version: "0".repeat(64) }, { topic: "pickup" }]) {
      assert.equal((await call("contact_seller_bot", { ...ask, ...override })).structuredContent.status, "confirmation_required");
    }
    noContactLinks(await call("select_product", { ...choice, widget_action_id: buttons.availability }));
    assert.equal(deliveries.length, 1);
    const reveal = await call("select_product", { ...choice, widget_action_id: buttons.shop_links });
    assert.deepEqual(reveal.structuredContent.links.map(link => link.url), shop.links.map(link => link.url));
    assert.equal(deliveries.length, 1);
    for (let i = 0; i < 2; i++) assert.equal((await call("contact_seller_bot", ask)).structuredContent.status, "acknowledged");
    assert.equal(deliveries.length, 2);
    assert.equal(deliveries[1].topic, "availability");
    for (const topic of ["pickup", "pack_options"]) {
      const scoped = { ...enquiry, topic, request_id: buttons[topic + "_request_id"], widget_action_id: buttons[topic] };
      assert.equal((await call("contact_seller_bot", { ...scoped, topic: "availability" })).structuredContent.status, "confirmation_required");
      for (let i = 0; i < 2; i++) assert.equal((await call("contact_seller_bot", scoped)).structuredContent.status, "acknowledged");
      assert.equal(deliveries.at(-1).topic, topic);
    }
    assert.equal(deliveries.length, 4);
  });

  await t.test("a host without buyer-turn metadata can render and explicitly confirm a scoped pickup enquiry", async () => {
    const count = deliveries.length;
    const ask = { ...enquiry, topic: "pickup", request_id: randomUUID() };
    const result = await call("contact_seller_bot", ask);
    const preview = result._meta["wakilku/enquiry-confirmation"];
    assert.equal(result.structuredContent.status, "confirmation_required");
    assert.equal(preview.product, shown.name);
    assert.equal(preview.shop, shop.name);
    assert.equal(deliveries.length, count);
    assert.ok(!JSON.stringify([result.structuredContent, result.content]).includes(preview.arguments.widget_action_id));
    const { tools } = await client.listTools();
    const descriptor = tools.find(tool => tool.name === "contact_seller_bot");
    const [panel] = (await client.readResource({ uri: descriptor._meta.ui.resourceUri })).contents;
    assert.match(panel.text, /Send enquiry/);
    const mismatch = await call("contact_seller_bot", { ...preview.arguments, topic: "pack_options" });
    assert.equal(mismatch.structuredContent.status, "confirmation_required");
    assert.equal(mismatch._meta?.["wakilku/enquiry-confirmation"], undefined);
    for (let i = 0; i < 2; i++) assert.equal((await call("contact_seller_bot", preview.arguments)).structuredContent.status, "acknowledged");
    assert.equal(deliveries.length, count + 1);
    assert.equal(deliveries.at(-1).request_id, ask.request_id);
  });

  await t.test("expired card buttons release no links and make no delivery", async t => {
    const picked = await buyerCall("Choose this product", "select_product", choice);
    const buttons = picked._meta["wakilku/contact-buttons"];
    const afterExpiry = Date.now() + 10 * 60_000;
    t.mock.method(Date, "now", () => afterExpiry);
    const count = deliveries.length;
    noContactLinks(await call("select_product", { ...choice, widget_action_id: buttons.shop_links }));
    const result = await call("contact_seller_bot", { ...enquiry, widget_action_id: buttons.availability, request_id: buttons.request_id });
    assert.equal(result.structuredContent.status, "confirmation_required");
    assert.equal(deliveries.length, count);
  });
});
