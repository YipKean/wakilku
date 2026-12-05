import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import test from "node:test";
import { search } from "./catalogue.mjs";
import { contactSellerBot, createSellerBot, selectProduct } from "./selection.mjs";

const source = new URL("../../output/buyer-handoff/ah-bakes-published.json", import.meta.url);
async function example() {
  const catalogue = JSON.parse(await readFile(source, "utf8"));
  const [card] = search(catalogue, { query: "matcha" });
  const args = { product_id: card.product_id, seen_terms_version: card.terms_version };
  return { catalogue, args, businessId: card.business_id };
}

test("selection releases ordered reviewed links only for a visible listing at the displayed terms", async () => {
  const { catalogue, args } = await example();
  const shop = catalogue.businesses[0];
  const approved = structuredClone(shop.links);
  shop.links.push({ label: "Unsafe", url: "http://127.0.0.1/private", kind: "custom" }, approved[0]);
  const missing = selectProduct(catalogue, { product_id: args.product_id });
  assert.equal(missing.status, "review_terms");
  assert.equal(missing.links, undefined);
  assert.equal(selectProduct(catalogue, args).links, undefined);
  const chosen = selectProduct(catalogue, args, undefined, "shop_links");
  assert.equal(chosen.status, "selected");
  assert.equal(chosen.product.description, "Homemade matcha cookies");
  assert.equal(chosen.seller.name, "Ah Bakes");
  assert.deepEqual(chosen.links, approved.map((link, index) => ({ ...link, simulated: index === 0 })));
  assert.equal(chosen.seller_bot.status, "unconfigured");
  assert.equal((await contactSellerBot(catalogue, { ...args, confirmed: true }, undefined, "availability")).status, "unconfigured");
  catalogue.products[0].price_minor++;
  assert.equal(selectProduct(catalogue, args).status, "review_terms");
  assert.equal(selectProduct(catalogue, args).links, undefined);
  shop.status = "unpublished";
  assert.deepEqual(selectProduct(catalogue, args), { status: "unavailable", product_id: args.product_id });
});

test("bot recipient comes from the operator's exact shop and validated address", async () => {
  const { catalogue, args, businessId } = await example();
  assert.equal(createSellerBot({}), undefined);
  const make = url => createSellerBot({ WAKILKU_SELLER_BOT_BUSINESS_ID: businessId, WAKILKU_SELLER_BOT_URL: url });
  for (const address of ["http://seller.test/enquiry", "https://user:pass@seller.test/enquiry",
    "https://10.0.0.1/enquiry", "https://seller.internal/enquiry", "https://seller.test/a#b",
    "https://seller.test/enquiry?recipient=client"]) assert.throws(() => make(address));
  const wrong = createSellerBot({ WAKILKU_SELLER_BOT_BUSINESS_ID: randomUUID(), WAKILKU_SELLER_BOT_URL: "https://bot.seller.example/enquiry" });
  assert.equal(selectProduct(catalogue, args, wrong).seller_bot.status, "unconfigured");
  assert.equal((await contactSellerBot(catalogue, { ...args, confirmed: true }, wrong, "availability")).status, "unconfigured");
});

test("explicit enquiry posts only public identifiers and retries once per intent at a bound receiver", async t => {
  const { catalogue, args, businessId } = await example();
  const deliveries = new Map();
  const posts = [];
  let reply = "accepted";
  const receiver = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString());
    posts.push({ body, headers: request.headers, method: request.method, path: request.url });
    let receipt = deliveries.get(body.request_id);
    if (!receipt) {
      receipt = { status: "accepted", business_id: body.business_id, product_id: body.product_id, request_id: body.request_id };
      deliveries.set(body.request_id, receipt);
    }
    if (reply === "redirect") return response.writeHead(307, { Location: "/unexpected" }).end();
    if (reply === "wrong") return response.end(JSON.stringify({ ...receipt, product_id: randomUUID() }));
    if (reply === "oversize") return response.end("x".repeat(4097));
    if (reply === "conflict") return response.writeHead(409).end();
    return response.writeHead(202, { "Content-Type": "application/json" }).end(JSON.stringify(receipt));
  });
  receiver.listen(0, "127.0.0.1");
  await once(receiver, "listening");
  t.after(() => new Promise(resolve => receiver.close(resolve)));
  const config = { WAKILKU_SELLER_BOT_BUSINESS_ID: businessId,
    WAKILKU_SELLER_BOT_URL: "http://127.0.0.1:" + receiver.address().port + "/enquiry" };
  const bot = createSellerBot(config);
  const request_id = randomUUID();
  const enquiry = { ...args, request_id, confirmed: true, buyer_message: "Do not forward any buyer details." };
  assert.equal(selectProduct(catalogue, args, bot).seller_bot.status, "available");
  assert.equal((await contactSellerBot(catalogue, { ...enquiry, confirmed: false }, bot, "availability")).status, "confirmation_required");
  assert.equal((await contactSellerBot(catalogue, { ...enquiry, seen_terms_version: undefined }, bot, "availability")).status, "review_terms");
  assert.equal(posts.length, 0);

  const send = (overrides = {}) => contactSellerBot(catalogue, { ...enquiry, ...overrides }, bot, overrides.topic ?? "availability");
  const [first, concurrent] = await Promise.all([send(), send()]);
  assert.deepEqual(first, { status: "acknowledged", product_id: args.product_id, request_id, topic: "availability" });
  assert.deepEqual(concurrent, first);
  assert.deepEqual(await send(), first);
  assert.equal((await send({ topic: "pickup" })).status, "conflict");
  assert.equal(posts.length, 1);
  assert.deepEqual(posts[0].body, { type: "product_enquiry", request_id, business_id: businessId,
    product_id: args.product_id, terms_version: args.seen_terms_version, topic: "availability" });
  assert.equal(posts[0].headers["idempotency-key"], request_id);
  assert.equal(posts[0].headers.authorization, undefined);
  assert.equal(posts[0].headers.cookie, undefined);
  assert.equal(posts[0].method, "POST");
  assert.equal(posts[0].path, "/enquiry");
  assert.deepEqual(await contactSellerBot(catalogue, enquiry, createSellerBot(config), "availability"), first);
  assert.equal(deliveries.size, 1);

  const retry = { request_id: randomUUID(), topic: "pack_options" };
  for (reply of ["redirect", "wrong", "oversize"]) assert.equal((await send(retry)).status, "unconfirmed");
  assert.equal((await send({ ...retry, topic: "pickup" })).status, "conflict");
  reply = "accepted";
  assert.equal((await send(retry)).status, "acknowledged");
  assert.equal(deliveries.size, 2);
  assert.ok(posts.every(post => post.path === "/enquiry"));
  reply = "conflict";
  assert.equal((await send({ request_id: randomUUID() })).status, "conflict");

  catalogue.products[0].status = "unpublished";
  const count = posts.length;
  assert.equal((await send()).status, "unavailable");
  assert.equal(posts.length, count);
});
