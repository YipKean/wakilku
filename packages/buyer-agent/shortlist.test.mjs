import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { addCardFile, registerCardResource } from "./card-resource.mjs";
import { productDetails, search, seedCatalogue } from "./catalogue.mjs";
import { pictureResult } from "./picture-card.mjs";

for (const format of ["png", "jpeg"]) {
  test(`the ${format} shortlist shows three distinct published products and expires when any changes`, async t => {
    const catalogue = await seedCatalogue();
    const source = search(catalogue, {});
    assert.ok(source.length > 3);
    const results = { products: [source[0], ...source] };
    const reply = addCardFile(await pictureResult(results, {}, "Matching products", catalogue, { browse: format === "png" }), {});
    const shown = reply._meta["wakilku/display"].items;
    assert.deepEqual(shown.map(p => p.product_id), source.slice(0, 3).map(p => p.product_id));
    assert.deepEqual(shown.map(p => p.name), source.slice(0, 3).map(p => p.name));
    assert.ok(shown.every(p => p.terms.includes("RM") && p.seller));
    assert.deepEqual(reply.content.map(block => block.type), ["text", "image", "resource_link"]);
    const card = reply.content[1], link = reply.content[2];
    const bytes = Buffer.from(card.data, "base64");
    const decoded = await sharp(bytes).metadata();
    assert.deepEqual([decoded.width, decoded.height, decoded.format], [840, 538, format]);
    if (format === "png") {
      const corner = await sharp(bytes).extract({ left: 0, top: 0, width: 1, height: 1 }).ensureAlpha().raw().toBuffer();
      assert.equal(corner[3], 0);
      assert.equal(link.name, "product-list.png");
    }
    assert.ok(bytes.length < 160_000);
    const server = new McpServer({ name: "shortlist", version: "1" });
    registerCardResource(server, async () => catalogue);
    const client = new Client({ name: "shopper", version: "1" });
    const [caller, service] = InMemoryTransport.createLinkedPair();
    await server.connect(service);
    await client.connect(caller);
    t.after(async () => { await client.close(); await server.close(); });
    const read = async () => (await client.readResource({ uri: link.uri })).contents[0].blob;
    assert.equal(await read(), card.data);
    const third = catalogue.products.find(p => p.id === shown[2].product_id);
    third.price_minor += 10;
    await assert.rejects(read, /unavailable/i);
    third.price_minor -= 10;
    assert.equal(await read(), card.data);
    catalogue.products.find(p => p.id === shown[1].product_id).status = "unpublished";
    await assert.rejects(read, /unavailable/i);
    const refreshed = await pictureResult({ products: productDetails(catalogue, { product_ids: shown.map(p => p.product_id) }) }, {}, "", catalogue);
    assert.deepEqual(refreshed._meta["wakilku/display"].items.map(p => p.product_id), [shown[0].product_id, shown[2].product_id]);
  });
}
