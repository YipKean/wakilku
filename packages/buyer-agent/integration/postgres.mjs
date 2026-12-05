import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Catalogue } from "../../business/dist/catalogue.js";
import { Pool, localPool, migrate } from "../../business/dist/database.js";
import { fixture, seed } from "../../business/dist/seed.js";
import { installTestApprovals, testApprovals } from "../../business/test-support/approvals.mjs";
import { createBuyerServer } from "../server.mjs";
import { discoveryEventHandler } from "../../discovery/catalogue-events.mjs";

test("MCP tools follow committed publications for the server-bound shop", async t => {
  const admin = localPool();
  const db = "wakilku_test_" + randomUUID().replaceAll("-", "");
  const role = "buyer_" + randomUUID().replaceAll("-", "");
  const url = new URL(process.env.DATABASE_URL);
  url.pathname = "/" + db;
  const pool = new Pool({ connectionString: url.href });
  const client = new Client({ name: "buyer-integration", version: "1" });
  let server, buyerPool;
  t.after(async () => {
    await client.close();
    if (server?.listening) await new Promise(resolve => server.close(resolve));
    await buyerPool?.end();
    await pool.end();
    await admin.query('DROP DATABASE IF EXISTS ' + db);
    await admin.query('DROP ROLE IF EXISTS ' + role);
    await admin.end();
  });
  await admin.query('CREATE DATABASE ' + db);
  await migrate(pool);
  await seed(pool);
  await installTestApprovals(pool);
  const password = randomUUID();
  await pool.query(`CREATE ROLE ${role} LOGIN PASSWORD '${password}'`);
  await pool.query('GRANT SELECT ON published_businesses, published_catalogue TO ' + role);
  url.username = role;
  url.password = password;
  process.env.DATABASE_URL = url.href;
  process.env.WAKILKU_CATALOGUE_MODE = "postgres";
  process.env.WAKILKU_BUSINESS_ID = fixture.businessId;
  server = createBuyerServer({ log() {} });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${server.address().port}/mcp`)));
  async function call(name, args = {}, text) {
    const result = await client.callTool({ name, arguments: args,
      ...(text && { _meta: { "wakilku/buyer-turn": { product_id: args.product_id, seen_terms_version: args.seen_terms_version, text } } }) });
    assert.ok(!result.isError);
    assert.doesNotMatch(JSON.stringify(result), /private_marker|private_floor|approvalId|catalogue_audit/);
    return result.structuredContent;
  }
  const service = new Catalogue(pool, testApprovals);
  const seller = { businessId: fixture.businessId, actorId: fixture.sellerId };
  const id = fixture.productId;
  async function reviewedCommand(action, expectedRevision, draftRevision) {
    const { approvalId } = await service.prepareConfirmation(seller, id, action, expectedRevision, draftRevision);
    return { productId: id, action, expectedRevision, draftRevision,
      approvalId, idempotencyKey: randomUUID(), requestId: randomUUID() };
  }
  const details = () => call("get_product_details", { product_ids: [id] });
  const contact = (product_id, seen_terms_version) => call("get_seller_contact", {
    product_id, seen_terms_version, channel: "human_support",
  }, "human support");
  assert.deepEqual((await call("search_products")).products, []);
  const publish = await reviewedCommand("publish", 1, 1);
  const published = await service.confirm(seller, publish);
  assert.equal(published.revision, 2);
  assert.deepEqual(await service.confirm(seller, { ...publish, requestId: randomUUID() }), published);
  const otherId = randomUUID();
  await pool.query("INSERT INTO products SELECT $2,$3,data || jsonb_build_object('id',$2::uuid,'business_id',$3::uuid) FROM products WHERE id=$1",
    [id, otherId, fixture.otherBusinessId]);
  await pool.query("UPDATE products SET data=data || '{\"private_floor\":100}'");
  await pool.query("UPDATE businesses SET data=data || '{\"private_marker\":true}'");
  buyerPool = new Pool({ connectionString: url.href });
  const observe = discoveryEventHandler(fixture.businessId, new Catalogue(buyerPool));
  const { rows: publications } = await pool.query("SELECT event FROM catalogue_outbox WHERE event->>'correlation_id' = $1", [publish.requestId]);
  assert.equal(publications.length, 1);
  const firstCandidate = await observe(publications[0].event);
  assert.equal(firstCandidate.action, "candidate");
  assert.equal(firstCandidate.listing.price_minor, 2800);
  assert.equal(firstCandidate.listing.product_id, id);
  assert.doesNotMatch(JSON.stringify(firstCandidate), /private_marker|private_floor/);
  const found = (await call("search_products")).products;
  assert.deepEqual(found.map(p => [p.product_id, p.price_minor, p.currency, p.unit, p.quantity_per_unit]), [[id, 2800, "MYR", "box", 10]]);
  assert.doesNotMatch(JSON.stringify(found), /https?:|links/);
  assert.deepEqual((await call("search_products", { business_id: fixture.otherBusinessId })).products, []);
  assert.equal((await call("get_seller_profile", { business_id: fixture.otherBusinessId })).status, "unavailable");
  assert.equal((await call("get_seller_profile", { business_id: fixture.businessId })).status, "published");
  assert.deepEqual((await call("get_product_details", { product_ids: [otherId] })).products, [{ product_id: otherId, status: "unavailable" }]);
  assert.equal((await contact(otherId)).status, "unavailable");
  assert.equal((await contact(id, found[0].terms_version)).simulated, true);
  const draft = await service.getDraft(seller, id);
  const keys = ["name","description","category","currency","unit","quantity_per_unit","media","tags","availability"];
  const fields = Object.fromEntries(keys.map(key => [key, draft.data[key]]));
  await service.saveDraft(seller, id, 1, { ...fields, price_minor: 3000 });
  assert.equal((await service.getDraft(seller, id)).data.price_minor, 3000);
  assert.equal((await details()).products[0].price_minor, 2800);
  // Restore the canonical row after the projection privacy probe.
  await pool.query("UPDATE products SET data=data - 'private_floor' WHERE id=$1", [id]);
  const budget = product_id => call("check_product_budget", { product_id, quantity: 1, quantity_unit: "packs" });
  assert.equal((await budget(id)).subtotal_sen, 2800);
  const withdraw = await reviewedCommand("withdraw", 2, 2);
  const withdrawn = await service.confirm(seller, withdraw);
  assert.equal(withdrawn.revision, 3);

  async function assertHidden(productId) {
    assert.deepEqual((await call("search_products", { query: "biskut" })).products, []);
    assert.deepEqual((await call("get_product_details", { product_ids: [productId] })).products,
      [{ product_id: productId, status: "unavailable" }]);
    assert.deepEqual(await budget(productId), { demo: true, product_id: productId, status: "unavailable" });
    assert.deepEqual(await contact(productId), { demo: true, status: "unavailable" });
  }
  await assertHidden(id);

  // Replay exact commands in reverse order. Their saved acknowledgements are historical.
  assert.deepEqual(await service.confirm(seller, { ...withdraw, requestId: randomUUID() }), withdrawn);
  assert.deepEqual(await service.confirm(seller, { ...publish, requestId: randomUUID() }), published);
  await assertHidden(id);
  const { rows } = await pool.query(`
    SELECT event FROM catalogue_outbox WHERE event->>'business_id' = $1
      AND event->'data'->>'product_id' = $2 ORDER BY (event->'data'->>'revision')::int
  `, [seller.businessId, id]);
  const events = rows.map(row => row.event);
  assert.deepEqual(events.map(e => [e.event_type, e.data.revision]), [
    ["product.published.v1", 2], ["product.unpublished.v1", 3],
  ]);
  assert.notEqual(events[0].event_id, events[1].event_id);
  assert.deepEqual(events.map(e => e.correlation_id), [publish.requestId, withdraw.requestId]);

  // Deliver committed envelopes out of order through the T3 consumer. T1 owns dispatch.
  for (const hint of [events[1], events[0], events[0]]) {
    assert.deepEqual(await observe(hint), { action: "remove", business_id: fixture.businessId, product_id: id });
    await assertHidden(hint.data.product_id);
  }
  await pool.query("UPDATE businesses SET data=jsonb_set(data,'{name}','{}') WHERE id=$1", [fixture.businessId]);
  const malformed = await client.callTool({ name: "get_seller_profile", arguments: { business_id: fixture.businessId } });
  assert.equal(malformed.isError, true);
  await pool.query("UPDATE businesses SET data=jsonb_set(data,'{name}',to_jsonb('Ah Bakes'::text)) WHERE id=$1", [fixture.businessId]);
  await pool.query('REVOKE SELECT ON published_catalogue FROM ' + role);
  const failed = await client.callTool({ name: "search_products", arguments: {} });
  assert.equal(failed.isError, true);
  assert.deepEqual(failed.content, [{ type: "text", text: "I couldn’t load the catalogue. Please try again." }]);
});
