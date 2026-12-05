import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { fixture, seed } from "../../business/dist/seed.js";
import { Pool, localPool, migrate } from "../../business/dist/database.js";
import { createSellerServer } from "../../business/seller-server.mjs";
import { provisionSession } from "../../business/local-session.mjs";
import { publicCatalogueReader, publishedFileReader } from "../public-http.mjs";
import { createBuyerServer } from "../server.mjs";

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return "http://127.0.0.1:" + server.address().port;
}

async function close(server) {
  if (!server?.listening) return;
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}

test("buyer reads T1's public HTTP projection after each seller publication and withdrawal", async t => {
  const admin = localPool();
  const db = "wakilku_t3_http_" + randomUUID().replaceAll("-", "");
  const database = new URL(process.env.DATABASE_URL);
  database.pathname = "/" + db;
  let pool, seller, buyer;
  const client = new Client({ name: "http-catalogue-integration", version: "1" });
  t.after(async () => {
    await client.close();
    await close(buyer);
    await close(seller);
    if (pool) await pool.end();
    await admin.query("DROP DATABASE IF EXISTS " + db);
    await admin.end();
  });
  await admin.query("CREATE DATABASE " + db);
  pool = new Pool({ connectionString: database.href });
  await migrate(pool);
  await seed(pool);
  seller = createSellerServer({ pool });
  const origin = await listen(seller);
  const snapshotUrl = origin + "/v1/public/businesses/" + fixture.businessId + "/catalogue";
  const token = await provisionSession(pool, "seller");
  async function action(name, body, extra = {}) {
    const url = origin + "/v1/products/" + fixture.productId + "/" + name;
    const response = await fetch(url, { method: "POST", headers: {
      authorization: "Bearer " + token, "content-type": "application/json", ...extra,
    }, body: JSON.stringify(body) });
    assert.equal(response.status, 200);
    return (await response.json()).data;
  }
  async function confirm(name, expectedRevision) {
    const revisions = { expected_revision: expectedRevision, draft_revision: 1 };
    const review = await action("review", { ...revisions, action: name });
    return action(name === "publish" ? "publish" : "unpublish", {
      ...revisions, approval_id: review.approval_id, confirmed: true,
    }, { "idempotency-key": randomUUID() });
  }

  // Each Node test file runs in an isolated process.
  process.env.WAKILKU_CATALOGUE_MODE = "http";
  process.env.WAKILKU_CATALOGUE_URL = snapshotUrl;
  process.env.WAKILKU_BUSINESS_ID = fixture.businessId;
  buyer = createBuyerServer({ log() {} });
  const endpoint = new URL("/mcp", await listen(buyer));
  await client.connect(new StreamableHTTPClientTransport(endpoint));
  const call = (name, args = {}) => client.callTool({ name, arguments: args });
  assert.deepEqual((await call("search_products")).structuredContent.products, []);
  await confirm("publish", 1);
  const result = await call("search_products", { area: "Puchong" });
  assert.equal(result.structuredContent.products[0].product_id, fixture.productId);
  assert.equal(result.structuredContent.products[0].price_minor, 2800);
  assert.deepEqual((await call("search_products", { business_id: fixture.otherBusinessId })).structuredContent.products, []);
  await confirm("withdraw", 2);
  const details = await call("get_product_details", { product_ids: [fixture.productId] });
  assert.deepEqual(details.structuredContent.products, [{ product_id: fixture.productId, status: "unavailable" }]);
  await close(seller);
  assert.equal((await call("search_products")).isError, true);
});

test("configured source accepts scoped snapshots and rejects redirects, unapproved rows and oversized bodies", async t => {
  const fixtureRoot = new URL("../../../proposal/contracts/catalogue-v1/", import.meta.url);
  const [shop, product] = await Promise.all(["business.json", "product.json"].map(async file =>
    JSON.parse(await readFile(new URL(file, fixtureRoot), "utf8"))
  ));
  let targetHits = 0;
  const server = createServer((req, res) => {
    assert.equal(req.headers.authorization, undefined);
    assert.equal(req.headers.cookie, undefined);
    assert.match(req.headers["cache-control"] ?? "", /no-cache|no-store/);
    if (req.url === "/redirect") return res.writeHead(302, { location: "/target" }).end();
    if (req.url === "/target") targetHits++;
    if (req.url === "/large") {
      res.writeHead(200, { "content-type": "application/json" });
      res.write(" ".repeat(2 * 1024 * 1024));
      return res.end(" {}");
    }
    if (req.url === "/private") return res.end(JSON.stringify({ businesses: [shop], products: [{ ...product, status: "draft" }] }));
    if (req.url === "/failed") return res.end(JSON.stringify({ success: false, data: { businesses: [], products: [] } }));
    res.end(JSON.stringify({ businesses: [shop], products: [product] }));
  });
  t.after(() => close(server));
  const base = await listen(server);
  const read = path => publicCatalogueReader(base + path, fixture.businessId)();
  assert.deepEqual(await read("/export"), { businesses: [shop], products: [product] });
  await assert.rejects(publicCatalogueReader(base + "/export", fixture.otherBusinessId)());
  for (const path of ["/redirect", "/large", "/private", "/failed"]) await assert.rejects(read(path));
  assert.equal(targetHits, 0);
  for (const url of ["http://example.com/export", "https://user:secret@example.com/export", "https://example.com/?token=secret"]) {
    assert.throws(() => publicCatalogueReader(url, fixture.businessId));
  }
});

test("a seller-approved file is revalidated for the selected shop after each replacement", async t => {
  const dir = await mkdtemp(join(tmpdir(), "wakilku-export-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "published.json");
  const root = new URL("../../../proposal/contracts/catalogue-v1/", import.meta.url);
  const [shop, product] = await Promise.all(["business.json", "product.json"].map(async name =>
    JSON.parse(await readFile(new URL(name, root), "utf8"))));
  const load = publishedFileReader(path, shop.id);
  await assert.rejects(load());
  await writeFile(path, JSON.stringify({ businesses: [shop], products: [product] }));
  assert.deepEqual((await load()).products, [product]);
  await assert.rejects(publishedFileReader(path, fixture.otherBusinessId)());
  await writeFile(path, JSON.stringify({ businesses: [shop], products: [] }));
  assert.deepEqual((await load()).products, []);
  await writeFile(path, JSON.stringify({ businesses: [shop], products: [{ ...product, status: "draft" }] }));
  await assert.rejects(load());
});
