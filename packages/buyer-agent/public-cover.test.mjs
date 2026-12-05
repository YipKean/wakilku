import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile, mkdtemp, writeFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import sharp from "sharp";
import { publicCoverReader } from "./public-http.mjs";
import { createBuyerServer } from "./server.mjs";

async function listen(server, t) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.closeAllConnections();
    return new Promise(done => server.close(done));
  });
  return "http://127.0.0.1:" + server.address().port;
}

test("MCP uses the published cover on the configured HTTP host and rechecks it for every file read", async t => {
  const fixture = new URL("../../proposal/contracts/catalogue-v1/", import.meta.url);
  const [shop, product] = await Promise.all(["business.json", "product.json"].map(async file =>
    JSON.parse(await readFile(new URL(file, fixture), "utf8"))));
  const asset = product.media[0].asset_id;
  const cataloguePath = "/v1/public/businesses/" + shop.id + "/catalogue";
  const coverPath = "/v1/public/businesses/" + shop.id + "/products/" + product.id + "/photos/" + asset;
  const jpeg = color => sharp({ create: { width: 64, height: 48, channels: 3, background: color } }).jpeg().toBuffer();
  const red = await jpeg("#ff0000");
  const blue = await jpeg("#0000ff");
  let bytes = red, published = true, reply = "ok", photoReads = 0;
  const origin = await listen(createServer((req, res) => {
    if (req.url === cataloguePath) return res.end(JSON.stringify({ businesses: [shop], products: published ? [product] : [] }));
    assert.equal(req.url, coverPath);
    assert.equal(req.headers.authorization, undefined);
    assert.equal(req.headers.cookie, undefined);
    assert.match(req.headers["cache-control"], /no-cache|no-store/);
    photoReads++;
    if (reply === "missing") return res.writeHead(404).end();
    if (reply === "redirect") return res.writeHead(302, { location: "/redirect-forbidden" }).end();
    if (reply === "html") return res.writeHead(200, { "content-type": "text/html" }).end(bytes);
    if (reply === "large") return res.writeHead(200, { "content-type": "image/jpeg", "content-length": 8388609 }).end();
    return res.writeHead(200, { "content-type": "image/jpeg" }).end(bytes);
  }), t);

  const directory = await mkdtemp(join(tmpdir(), "wakilku-old-cover-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(join(directory, asset + ".jpg"), blue);
  // Each test file runs in its own process.
  Object.assign(process.env, {
    WAKILKU_CATALOGUE_MODE: "http", WAKILKU_CATALOGUE_URL: origin + cataloguePath,
    WAKILKU_BUSINESS_ID: shop.id, WAKILKU_PUBLIC_ASSETS_DIR: directory,
  });
  const endpoint = await listen(createBuyerServer({ log() {} }), t);
  const client = new Client({ name: "published-cover-test", version: "1" });
  t.after(() => client.close());
  await client.connect(new StreamableHTTPClientTransport(new URL("/mcp", endpoint)));
  const search = () => client.callTool({ name: "search_products", arguments: {} });
  const file = result => result._meta["wakilku/attachment"].uri;
  const image = result => result.content.find(block => block.type === "image").data;
  // Sample inside the first thumbnail, below the listing text when a photo is missing.
  const pixel = result => sharp(Buffer.from(image(result), "base64"))
    .extract({ left: 75, top: 178, width: 1, height: 1 }).ensureAlpha().raw().toBuffer();
  const first = await search();
  const redPixel = await pixel(first);
  assert.ok(redPixel[0] > 230 && redPixel[2] < 15 && redPixel[3] === 255);
  assert.equal((await client.readResource({ uri: file(first) })).contents[0].blob, image(first));
  assert.equal(photoReads, 2);
  bytes = blue;
  await assert.rejects(client.readResource({ uri: file(first) }), /unavailable/i);
  const replaced = await search();
  assert.notEqual(file(replaced), file(first));
  const bluePixel = await pixel(replaced);
  assert.ok(bluePixel[2] > 230 && bluePixel[0] < 15 && bluePixel[3] === 255);
  for (reply of ["missing", "redirect", "html", "large"]) assert.equal((await pixel(await search()))[3], 0);
  await assert.rejects(client.readResource({ uri: file(replaced) }), /unavailable/i);
  reply = "ok";
  bytes = Buffer.from("bad JPEG payload");
  assert.equal((await pixel(await search()))[3], 0);
  const read = publicCoverReader(origin, shop.id);
  const reads = photoReads;
  await assert.rejects(read(shop.id, product.id, "../escape"));
  await assert.rejects(read(product.id, product.id, asset));
  published = false;
  assert.deepEqual((await search()).structuredContent.products, []);
  await assert.rejects(client.readResource({ uri: file(first) }), /unavailable/i);
  assert.equal(photoReads, reads);
});
