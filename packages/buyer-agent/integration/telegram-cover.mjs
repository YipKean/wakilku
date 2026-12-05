import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { spawn } from "node:child_process";
import test from "node:test";
import sharp from "sharp";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Pool, localPool, migrate } from "../../business/dist/database.js";
import { fixture, seed } from "../../business/dist/seed.js";
import { provisionSession } from "../../business/local-session.mjs";
import { createSellerServer } from "../../business/seller-server.mjs";
import { catalogueReview } from "../../seller-agent/catalogue-review.mjs";
import { createSellerBot } from "../../../apps/telegram/seller-bot.mjs";

function telegram(catalogue, authorization, images) {
  let sequence = 0, last, preview;
  const chat = { type: "private", id: 2002 }, from = { id: chat.id, is_bot: false };
  const bot = createSellerBot({
    token: "9001:" + "x".repeat(32), sellerId: chat.id, authorization, catalogue,
    async fetchImpl(url, init) {
      if (init.method === "GET") return new Response(images.get(new URL(url).pathname.split("/").pop().slice(0, -4)));
      const method = url.split("/").pop();
      const multipart = init.body instanceof FormData;
      const fields = multipart ? Object.fromEntries(init.body) : JSON.parse(init.body);
      if (multipart) preview = Buffer.from(await fields.photo.arrayBuffer());
      if (method === "getFile") return Response.json({ ok: true, result: {
        file_id: fields.file_id, file_size: images.get(fields.file_id).length, file_path: "photos/" + fields.file_id + ".jpg",
      } });
      last = { chat, from: { is_bot: true, id: 9001 }, message_id: ++sequence, ...fields };
      return Response.json({ ok: true, result: last });
    },
  });
  async function send(fields) {
    await bot.handleUpdate({ update_id: ++sequence, message: { message_id: sequence, from, chat, ...fields } });
    return last;
  }
  return {
    preview: () => preview,
    send: text => send({ text }),
    photo: id => send({ caption: "Yes RM1", photo: [{ file_id: id, width: 32, height: 32, file_size: images.get(id).length }] }),
    async tap(message) {
      assert.ok(message.reply_markup, message.text);
      await bot.handleUpdate({ update_id: ++sequence, callback_query: { id: String(sequence), from, message,
        data: message.reply_markup.inline_keyboard[0][0].callback_data } });
      return last;
    },
  };
}

test("Telegram seller cover reaches a separate buyer process only after publication", { timeout: 60_000 }, async t => {
  const name = "wakilku_photo_e2e_" + randomUUID().replaceAll("-", "");
  const admin = localPool(), url = new URL(process.env.DATABASE_URL);
  url.pathname = "/" + name;
  let pool, seller, buyer;
  const client = new Client({ name: "photo-rehearsal", version: "1" });
  t.after(async () => {
    await client.close();
    if (buyer && buyer.exitCode === null && buyer.signalCode === null) {
      const exit = once(buyer, "exit");
      buyer.kill();
      await exit;
    }
    if (seller?.listening) {
      seller.closeAllConnections();
      await new Promise(done => seller.close(done));
    }
    await pool?.end();
    try { await admin.query("DROP DATABASE IF EXISTS " + name); } finally { await admin.end(); }
  });
  await admin.query("CREATE DATABASE " + name);
  pool = new Pool({ connectionString: url.href });
  await migrate(pool);
  await seed(pool);
  seller = createSellerServer({ pool });
  seller.listen(0, "127.0.0.1");
  await once(seller, "listening");
  const origin = "http://127.0.0.1:" + seller.address().port;
  const { businessId: shopId, productId } = fixture;
  const path = "/v1/public/businesses/" + shopId;
  // Give the buyer only the public endpoint, without a seller token, database or shared directory.
  buyer = spawn(process.execPath, ["--input-type=module", "-e", `
    import { createBuyerServer } from "./server.mjs";
    const server = createBuyerServer({ log() {} });
    server.listen(0, "127.0.0.1", () => process.send(server.address().port));
  `], { cwd: new URL("../", import.meta.url), stdio: ["ignore", "ignore", "inherit", "ipc"],
    env: { WAKILKU_BUSINESS_ID: shopId, WAKILKU_CATALOGUE_MODE: "http", WAKILKU_CATALOGUE_URL: origin + path + "/catalogue" } });
  const [port] = await once(buyer, "message", { signal: AbortSignal.timeout(12_000) });
  await client.connect(new StreamableHTTPClientTransport(new URL("http://127.0.0.1:" + port + "/mcp")));
  const search = () => client.callTool({ name: "search_products", arguments: { query: "matcha" } });
  const items = card => card._meta["wakilku/display"].items;
  const jpeg = color => sharp({ create: { width: 32, height: 32, channels: 3, background: color } }).jpeg().toBuffer();
  const images = new Map([["red", await jpeg("#ff0000")], ["blue", await jpeg("#0000ff")]]);
  const authorization = "Bearer " + await provisionSession(pool, "seller");
  const adapter = catalogueReview({ origin, shopId, productId });
  const tg = telegram(adapter, authorization, images);
  const privateDraft = async () => (await (await fetch(origin + "/v1/seller/products/" + productId, { headers: { authorization } })).json()).data.draft;
  const publicPhoto = id => fetch(origin + path + "/products/" + productId + "/photos/" + id);

  await tg.send("Matcha cookies RM28 per box of 10");
  const review = await tg.photo("red");
  assert.match(review.text, /RM28\.00/);
  await tg.tap(review);
  const publish = await tg.send("/publish");
  const redId = (await privateDraft()).data.media[0].asset_id;
  assert.match(publish.text, new RegExp(redId));
  assert.ok(tg.preview());
  const restarted = telegram(catalogueReview({ origin, shopId, productId }), authorization, images);
  await restarted.tap(await restarted.send("Matcha cookies RM28 per box of 10"));
  const recovered = await restarted.send("/publish");
  assert.match(recovered.text, new RegExp(redId));
  assert.deepEqual(restarted.preview(), tg.preview());
  assert.equal((await publicPhoto(redId)).status, 404);
  assert.deepEqual(items(await search()), []);
  await tg.tap(publish);
  const first = await search();
  assert.equal(items(first)[0].artwork, "photo");
  const uri = first.content.find(block => block.type === "resource_link").uri;
  const pixel = async asset => sharp(Buffer.from(asset.split(",")[1], "base64")).raw().toBuffer();
  const rgb = await pixel(items(first)[0].photo);
  assert.ok(rgb[0] > 230 && rgb[2] < 20);

  await tg.tap(await tg.photo("blue"));
  assert.match((await tg.send("/publish")).text, /withdrawal/i);
  assert.equal((await publicPhoto(redId)).status, 200);
  await tg.tap(await tg.send("/withdraw"));
  assert.deepEqual(items(await search()), []);
  await assert.rejects(client.readResource({ uri }), /unavailable/i);
  await tg.send("/publish");
  const blueId = (await privateDraft()).data.media[0].asset_id;
  assert.notEqual(blueId, redId);
  assert.equal((await publicPhoto(blueId)).status, 404);
  await tg.tap(await tg.send("/removephoto"));
  const restored = await tg.send("/publish");
  assert.match(restored.text, new RegExp(redId));
  assert.deepEqual(tg.preview(), restarted.preview());
  assert.equal((await privateDraft()).data.media[0].asset_id, redId);
  await tg.tap(await tg.photo("blue"));
  const replacement = await tg.send("/publish");
  await tg.tap(replacement);
  const second = await search();
  const cool = await pixel(items(second)[0].photo);
  assert.ok(cool[2] > 230 && cool[0] < 20);
  assert.equal((await publicPhoto(redId)).status, 404);
  await tg.tap(await tg.send("/withdraw"));
  assert.deepEqual(items(await search()), []);
});
