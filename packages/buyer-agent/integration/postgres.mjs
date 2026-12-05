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

test("MCP tools follow committed publications for the server-bound shop", async t => {
  const admin = localPool();
  const db = "wakilku_test_" + randomUUID().replaceAll("-", "");
  const role = "buyer_" + randomUUID().replaceAll("-", "");
  const url = new URL(process.env.DATABASE_URL);
  url.pathname = "/" + db;
  const pool = new Pool({ connectionString: url.href });
  const client = new Client({ name: "buyer-integration", version: "1" });
  let server;
  t.after(async () => {
    await client.close();
    if (server?.listening) await new Promise(resolve => server.close(resolve));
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
  async function call(name, args = {}) {
    const result = await client.callTool({ name, arguments: args });
    assert.ok(!result.isError);
    assert.doesNotMatch(JSON.stringify(result), /private_marker|private_floor|approvalId|catalogue_audit/);
    return result.structuredContent;
  }
  const service = new Catalogue(pool, testApprovals);
  const seller = { businessId: fixture.businessId, actorId: fixture.sellerId };
  const id = fixture.productId;
  async function confirm(action, expectedRevision, draftRevision) {
    const { approvalId } = await service.prepareConfirmation(seller, id, action, expectedRevision, draftRevision);
    await service.confirm(seller, { productId: id, action, expectedRevision, draftRevision,
      approvalId, idempotencyKey: randomUUID(), requestId: randomUUID() });
  }
  const details = () => call("get_product_details", { product_ids: [id] });
  const contact = product_id => call("get_seller_contact", {
    product_id, channel: "human_support", buyer_request: "human support",
  });
  assert.deepEqual((await call("search_products")).products, []);
  await confirm("publish", 1, 1);
  const otherId = randomUUID();
  await pool.query("INSERT INTO products SELECT $2,$3,data || jsonb_build_object('id',$2::uuid,'business_id',$3::uuid) FROM products WHERE id=$1",
    [id, otherId, fixture.otherBusinessId]);
  await pool.query("UPDATE products SET data=data || '{\"private_floor\":100}'");
  await pool.query("UPDATE businesses SET data=data || '{\"private_marker\":true}'");
  const found = (await call("search_products")).products;
  assert.deepEqual(found.map(p => [p.product_id, p.price_minor, p.currency, p.unit, p.quantity_per_unit]), [[id, 2800, "MYR", "box", 10]]);
  assert.doesNotMatch(JSON.stringify(found), /https?:|links/);
  assert.deepEqual((await call("search_products", { business_id: fixture.otherBusinessId })).products, []);
  assert.equal((await call("get_seller_profile", { business_id: fixture.otherBusinessId })).status, "unavailable");
  assert.equal((await call("get_seller_profile", { business_id: fixture.businessId })).status, "published");
  assert.deepEqual((await call("get_product_details", { product_ids: [otherId] })).products, [{ product_id: otherId, status: "unavailable" }]);
  assert.equal((await contact(otherId)).status, "unavailable");
  assert.equal((await contact(id)).simulated, true);
  const draft = await service.getDraft(seller, id);
  const keys = ["name","description","category","currency","unit","quantity_per_unit","media","tags","availability"];
  const fields = Object.fromEntries(keys.map(key => [key, draft.data[key]]));
  await service.saveDraft(seller, id, 1, { ...fields, price_minor: 3000 });
  assert.equal((await service.getDraft(seller, id)).data.price_minor, 3000);
  assert.equal((await details()).products[0].price_minor, 2800);
  // Restore the canonical row after the projection privacy probe.
  await pool.query("UPDATE products SET data=data - 'private_floor' WHERE id=$1", [id]);
  await confirm("withdraw", 2, 2);
  assert.deepEqual((await call("search_products")).products, []);
  assert.deepEqual((await details()).products, [{ product_id: id, status: "unavailable" }]);
  assert.equal((await contact(id)).status, "unavailable");
  await pool.query("UPDATE businesses SET data=jsonb_set(data,'{name}','{}') WHERE id=$1", [fixture.businessId]);
  const malformed = await client.callTool({ name: "get_seller_profile", arguments: { business_id: fixture.businessId } });
  assert.equal(malformed.isError, true);
  await pool.query("UPDATE businesses SET data=jsonb_set(data,'{name}',to_jsonb('Ah Bakes'::text)) WHERE id=$1", [fixture.businessId]);
  await pool.query('REVOKE SELECT ON published_catalogue FROM ' + role);
  const failed = await client.callTool({ name: "search_products", arguments: {} });
  assert.equal(failed.isError, true);
  assert.deepEqual(failed.content, [{ type: "text", text: "I couldn’t load the catalogue. Please try again." }]);
});
