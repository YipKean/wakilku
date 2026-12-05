import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { search, readCatalogue } from "./catalogue.mjs";
import { drainEnquiryNotifications } from "../../apps/telegram/enquiry-delivery.mjs";
import { createSellerBot } from "./seller-bot.mjs";

const sellerMain = fileURLToPath(new URL("../seller-agent/enquiries.mjs", import.meta.url));

async function startReceiver(cleanup, env, port = 0) {
  const child = spawn(process.execPath, [sellerMain], {
    env: { ...env, WAKILKU_ENQUIRY_PORT: String(port) }, stdio: ["ignore", "pipe", "inherit"],
  });
  const exited = once(child, "exit");
  async function stop() {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    await exited;
  }
  cleanup.push(stop);
  for await (const line of createInterface({ input: child.stdout })) {
    const match = /^Enquiry receiver listening on 127\.0\.0\.1:(\d+)$/.exec(line);
    if (match) return { url: "http://127.0.0.1:" + match[1] + "/enquiries", port: Number(match[1]), stop };
  }
  throw new Error("Seller receiver exited before listening");
}

function post(url, body, key = body.request_id) {
  return fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify(body) });
}

test("retry after a lost acknowledgement and a receiver process restart delivers one seller enquiry", { timeout: 20_000 }, async t => {
  const dir = await mkdtemp(join(tmpdir(), "wakilku-enquiry-"));
  const cleanup = [() => rm(dir, { recursive: true, force: true })];
  t.after(async () => {
    for (const close of cleanup.reverse()) await close();
  });
  const snapshot = join(dir, "published.sqlite");
  await copyFile(new URL("../../assets/catalogue-library/wakilku.sqlite", import.meta.url), snapshot);
  const shopId = "00000000-0000-4000-8000-000000000001";
  const catalogue = await readCatalogue({ WAKILKU_CATALOGUE_DB: snapshot, WAKILKU_SHOP_ID: shopId });
  const [listing] = search(catalogue, { query: "matcha" });
  const path = join(dir, "inbox.sqlite");
  const env = { WAKILKU_ENQUIRY_DB: path, WAKILKU_ENQUIRY_SHOP_ID: shopId, WAKILKU_CATALOGUE_DB: snapshot };
  const receiver = await startReceiver(cleanup, env);
  let db = new DatabaseSync(path);
  cleanup.push(() => { if (db.isOpen) db.close(); });
  const enquiry = { type: "product_enquiry", request_id: "00000000-0000-4000-8000-00000000000a", business_id: listing.business_id,
    product_id: listing.product_id, terms_version: listing.terms_version, topic: "pickup" };
  const receipt = { status: "accepted", request_id: enquiry.request_id, business_id: listing.business_id, product_id: listing.product_id };
  const attempts = [];
  const relay = createServer(async (req, res) => {
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const response = await fetch(receiver.url, { method: req.method, headers: {
        "Content-Type": req.headers["content-type"], "Idempotency-Key": req.headers["idempotency-key"] ?? "",
      }, body: Buffer.concat(chunks) });
      const body = await response.json();
      attempts.push({ code: response.status, body });
      // First response is lost after the real receiver committed and acknowledged.
      if (attempts.length === 1) return res.destroy();
      res.writeHead(response.status, { "Content-Type": "application/json" }).end(JSON.stringify(body));
    } catch (error) {
      res.destroy(error);
    }
  });
  relay.listen(0, "127.0.0.1");
  await once(relay, "listening");
  cleanup.push(() => new Promise(resolve => relay.close(resolve)));
  const bot = createSellerBot({ WAKILKU_SELLER_BOT_BUSINESS_ID: shopId, WAKILKU_SELLER_BOT_URL: "http://127.0.0.1:" + relay.address().port + "/enquiries" });

  assert.equal((await bot.send(enquiry)).status, "unconfirmed");
  assert.deepEqual(attempts, [{ code: 200, body: receipt }]);
  const deliveries = () => db.prepare("SELECT request_id FROM product_enquiries ORDER BY rowid").all().map(r => r.request_id);
  const entry = () => ({ ...db.prepare("SELECT * FROM product_enquiries WHERE request_id = ?").get(enquiry.request_id) });
  const stored = entry();
  assert.deepEqual(stored, { request_id: enquiry.request_id, business_id: listing.business_id, product_id: listing.product_id,
    terms_version: listing.terms_version, topic: "pickup", created_at: stored.created_at });
  assert.ok(stored.created_at);
  assert.deepEqual(deliveries(), [enquiry.request_id]);

  // Use the real shop-scoped notification store and a simulated Telegram recipient.
  let messages = 0;
  const notify = () => drainEnquiryNotifications({ shopId, dbPath: path, chatId: 1234,
    token: "123456:abcdefghijklmnopqrstuvwxyz", fetchImpl: async (_url, options) => {
      messages++;
      assert.ok(JSON.parse(options.body).text.includes(enquiry.request_id));
      return Response.json({ ok: true, result: { message_id: messages, chat: { type: "private", id: 1234 } } });
    } });
  assert.deepEqual(await notify(), { claimed: 1, sent: 1, ambiguous: 0 });
  db.close();
  await receiver.stop();
  await startReceiver(cleanup, env, receiver.port);
  db = new DatabaseSync(path);
  assert.equal((await bot.send(enquiry)).status, "acknowledged");
  assert.deepEqual(attempts, [{ code: 200, body: receipt }, { code: 200, body: receipt }]);
  assert.deepEqual(entry(), stored);
  assert.deepEqual(deliveries(), [enquiry.request_id]);
  assert.deepEqual(await notify(), { claimed: 0, sent: 0, ambiguous: 0 });
  assert.equal(messages, 1);
  const alternateCase = { ...enquiry, request_id: enquiry.request_id.toUpperCase() };
  assert.deepEqual(await (await post(receiver.url, alternateCase)).json(), receipt);
  assert.equal((await createSellerBot({ WAKILKU_SELLER_BOT_BUSINESS_ID: shopId,
    WAKILKU_SELLER_BOT_URL: receiver.url }).send(alternateCase)).status, "acknowledged");

  assert.equal((await post(receiver.url, { ...enquiry, topic: "availability" })).status, 409);
  assert.deepEqual(deliveries(), [enquiry.request_id]);

  // Independent receiver processes racing on a fresh ID must also insert once.
  const worker = await startReceiver(cleanup, env);
  const other = { ...enquiry, request_id: randomUUID() };
  db.exec(`CREATE TRIGGER refuse_write BEFORE INSERT ON product_enquiries BEGIN
    SELECT RAISE(ABORT, 'simulated write failure');
  END;`);
  assert.equal((await post(receiver.url, other)).status, 503);
  assert.deepEqual(deliveries(), [enquiry.request_id]);
  db.exec("DROP TRIGGER refuse_write");
  db.exec("BEGIN IMMEDIATE");
  const pending = Promise.all([post(receiver.url, other), post(worker.url, other)]);
  const unlock = setTimeout(() => db.exec("ROLLBACK"), 75);
  let replies;
  try { replies = await pending; }
  finally {
    clearTimeout(unlock);
    if (db.isTransaction) db.exec("ROLLBACK");
  }
  for (const reply of replies) {
    assert.equal(reply.status, 200);
    assert.deepEqual(await reply.json(), { ...receipt, request_id: other.request_id });
  }
  assert.deepEqual(deliveries(), [enquiry.request_id, other.request_id]);

  // A historical receipt remains valid after withdrawal. A fresh enquiry must still qualify.
  const source = new DatabaseSync(snapshot);
  try { source.prepare("DELETE FROM published_products WHERE id = ?").run(listing.product_id); }
  finally { source.close(); }
  assert.deepEqual(await (await post(receiver.url, enquiry)).json(), receipt);
  assert.equal((await post(receiver.url, { ...enquiry, request_id: randomUUID() })).status, 409);
  assert.deepEqual(entry(), stored);
  assert.deepEqual(deliveries(), [enquiry.request_id, other.request_id]);
});
