import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createEnquiryReceiver } from "./enquiries.mjs";
import { seedCatalogue, productDetails } from "../buyer-agent/catalogue.mjs";
import { createSellerBot } from "../buyer-agent/seller-bot.mjs";

async function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "wakilku-enquiries-"));
  const dbPath = join(dir, "inbox.sqlite");
  const current = await seedCatalogue();
  const shopId = current.businesses[0].id;
  const [product] = productDetails(current, { product_ids: [current.products[0].id] });
  const enquiry = {
    type: "product_enquiry", request_id: randomUUID(), business_id: shopId,
    product_id: product.product_id, terms_version: product.terms_version, topic: "availability",
  };
  let receiver, url;
  t.after(async () => {
    await receiver?.close();
    rmSync(dir, { recursive: true });
  });
  async function restart(catalogue = () => current) {
    await receiver?.close();
    receiver = createEnquiryReceiver({ shopId, dbPath, catalogue });
    const { port } = await receiver.listen();
    url = `http://127.0.0.1:${port}/enquiries`;
  }
  await restart();
  return {
    current, enquiry, restart,
    send(input = enquiry) {
      // Independent senders bypass the buyer's in-process retry cache.
      return createSellerBot({ WAKILKU_SELLER_BOT_URL: url, WAKILKU_SELLER_BOT_BUSINESS_ID: shopId }).send(input);
    },
    async post(body, headers = {}) {
      const res = await fetch(url, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body),
        headers: { "content-type": "application/json", "idempotency-key": enquiry.request_id, ...headers } });
      await res.json();
      return res.status;
    },
    count() {
      const db = new DatabaseSync(dbPath, { readOnly: true });
      try { return db.prepare("SELECT count(*) AS n FROM product_enquiries").get().n; }
      finally { db.close(); }
    },
  };
}

test("independent senders and restart during outage produce one durable acknowledgement", async t => {
  const { send, enquiry, restart, count } = await fixture(t);
  const results = await Promise.all([send(), send(), send()]);
  assert.ok(results.every(result => result.status === "acknowledged"));
  await restart(() => { throw new Error("offline"); });
  assert.equal((await send()).status, "acknowledged");
  assert.equal((await send({ ...enquiry, topic: "pickup" })).status, "conflict");
  assert.equal((await send({ ...enquiry, request_id: randomUUID() })).status, "unconfirmed");
  assert.equal(count(), 1);
});

test("wrong shop, changed price and withdrawal cannot insert an enquiry", async t => {
  const { post, current, enquiry, count } = await fixture(t);
  assert.equal(await post({ ...enquiry, business_id: randomUUID() }), 400);
  current.products[0].price_minor++;
  assert.equal(await post(enquiry), 409);
  current.products = [];
  assert.equal(await post(enquiry), 409);
  assert.equal(count(), 0);
});

test("rejects extra fields, forged keys, foreign origins and malformed or oversized JSON", async t => {
  const { post, enquiry, count } = await fixture(t);
  assert.equal(await post({ ...enquiry, contact: "unwanted" }), 400);
  assert.equal(await post(enquiry, { "idempotency-key": randomUUID() }), 400);
  assert.equal(await post(enquiry, { origin: "https://example.org" }), 403);
  assert.equal(await post("{"), 400);
  assert.equal(await post("x".repeat(4097)), 413);
  assert.equal(count(), 0);
});
