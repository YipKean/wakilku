import { checkChat } from "./chat.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { Catalogue } from "../../business/dist/catalogue.js";
import { Pool, localPool, migrate } from "../../business/dist/database.js";
import { fixture, seed } from "../../business/dist/seed.js";
import { requestedAction } from "../../buyer-agent/contact-consent.mjs";
import { productDetails } from "../../buyer-agent/catalogue.mjs";
import { contactSellerBot, createSellerBot } from "../../buyer-agent/selection.mjs";
import { discoveryEventHandler } from "../../discovery/catalogue-events.mjs";
import { createEnquiryReceiver } from "../../seller-agent/enquiries.mjs";
import { sellerConfirmation } from "../../seller-approval/seller-confirmation.mjs";
import { campaignEventHandler } from "../catalogue-events.mjs";

test("committed publication and withdrawal reach campaigns, discovery and the enquiry inbox", async t => {
  const admin = localPool();
  const name = "wakilku_t2_" + randomUUID().replaceAll("-", "");
  const url = new URL(process.env.DATABASE_URL);
  url.pathname = "/" + name;
  const pool = new Pool({ connectionString: url.href });
  const dir = mkdtempSync(join(tmpdir(), "wakilku-inbox-"));
  let receiver;
  t.after(async () => {
    await receiver?.close();
    rmSync(dir, { recursive: true });
    await pool.end();
    try { await admin.query(`DROP DATABASE IF EXISTS "${name}"`); }
    finally { await admin.end(); }
  });
  await admin.query(`CREATE DATABASE "${name}"`);
  await migrate(pool);
  await seed(pool);

  const { businessId, productId, sellerId } = fixture;
  const seller = sellerConfirmation(pool, async () => ({ businessId, actorId: sellerId }));
  async function commit(action, expectedRevision) {
    const change = { productId, action, expectedRevision, draftRevision: 1 };
    const { approvalId } = await seller.prepare(change);
    const requestId = randomUUID();
    await seller.confirm({ ...change, approvalId, requestId, idempotencyKey: randomUUID() });
    const { rows } = await pool.query("SELECT event FROM catalogue_outbox WHERE event->>'correlation_id' = $1", [requestId]);
    assert.equal(rows.length, 1);
    return rows[0].event;
  }

  const catalogue = new Catalogue(pool);
  const discover = discoveryEventHandler(businessId, catalogue);
  let offline = true;
  const promote = campaignEventHandler(businessId, {
    readPublished(id) {
      if (offline) throw new Error("simulated read failure");
      return catalogue.readPublished(id);
    },
  });
  const published = await commit("publish", 1);
  assert.equal((await discover(published)).action, "candidate");
  await assert.rejects(promote(published), /simulated read failure/);
  offline = false;
  const { draft } = await promote(published);
  const campaign = promote.getCampaign(productId);
  const reviewed = campaign.approve(draft.revision);
  assert.deepEqual((await promote(published)).draft, reviewed);
  assert.match(campaign.export(reviewed.revision), /RM28\.00/);

  const read = () => catalogue.readPublished(businessId);
  receiver = createEnquiryReceiver({ shopId: businessId, dbPath: join(dir, "inbox.sqlite"), catalogue: read });
  const { port } = await receiver.listen();
  const bot = createSellerBot({
    WAKILKU_SELLER_BOT_BUSINESS_ID: businessId,
    WAKILKU_SELLER_BOT_URL: `http://127.0.0.1:${port}/enquiries`,
  });
  const snapshot = await read();
  const [product] = productDetails(snapshot, { product_ids: [productId] });
  const enquire = text => contactSellerBot(snapshot, {
    product_id: productId, seen_terms_version: product.terms_version, request_id: randomUUID(), confirmed: true,
  }, bot, requestedAction(text));
  const request = "Ask the seller about availability";
  assert.equal((await enquire("Is it in stock?")).status, "confirmation_required");
  assert.equal((await enquire(request)).status, "acknowledged");
  const withdrawn = await commit("withdraw", 2);
  assert.equal((await enquire(request)).status, "conflict");
  for (const hint of [published, withdrawn, published]) {
    assert.equal((await discover(hint)).action, "remove");
    assert.equal((await promote(hint)).action, "remove");
    assert.throws(() => campaign.export(reviewed.revision));
  }
  await t.test("web and Telegram seller confirmations through T1 HTTP", () => checkChat(pool, catalogue, join(dir, "campaign.sqlite")));
});
