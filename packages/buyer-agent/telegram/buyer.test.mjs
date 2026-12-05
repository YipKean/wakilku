import assert from "node:assert/strict";
import test from "node:test";
import { createBuyer } from "./buyer.mjs";
import { connectCatalogue, localCatalogue, poll, telegramApi } from "./bot.mjs";

const human = id => ({ id, is_bot: false });
const botId = 42;
function harness(call, clock = Date.now) {
  const sent = [];
  let counter = 100;
  const api = async (method, payload) => {
    const message_id = ++counter;
    sent.push({ method, ...payload, message_id });
    return { message_id };
  };
  const handle = createBuyer({ callTool: call, api, botId, now: clock });
  const msg = (text, id = 12, type = "private") => handle({ message: { chat: { id, type }, from: human(id), text } });
  const tap = (card, action, id = 12, options = {}) => handle({ callback_query: {
    id: "tap", from: human(id), data: card.reply_markup.inline_keyboard.flat().find(b => b.callback_data.endsWith("." + action)).callback_data,
    message: { chat: { type: "private", id }, message_id: card.message_id, from: { id: botId, is_bot: true }, ...options },
  } });
  return { sent, msg, tap };
}

test("private Telegram turns use Kean’s MCP server and the published SQLite handoff", async t => {
  const demo = await localCatalogue({});
  t.after(() => { demo.server.closeAllConnections(); demo.server.close(); });
  const client = await connectCatalogue(demo.url);
  t.after(() => client.close());
  const calls = [];
  const { msg, sent, tap } = harness((name, args, meta) => {
    calls.push([name, args]); return client.callTool({ name, arguments: args, _meta: meta });
  });
  await msg("/start");
  await msg("Ada biskut bawah RM30 dekat Puchong?");
  const card = sent.at(-1);
  assert.equal(card.method, "sendPhoto");
  assert.equal(Buffer.from(card.photo, "base64").readUInt32BE(0), 0x89504e47);
  assert.match(card.caption, /Matcha Cookies.*RM28.*box of 10/);
  assert.doesNotMatch(card.caption, /https?:/);
  assert.deepEqual(calls[0][1], { query: "biskut", area: "puchong", max_price_sen: 2999, offset: 0, limit: 3 });
  await tap(card, "budget");
  assert.match(sent.at(-1).text, /How many/);
  await msg("12 pieces RM50");
  assert.match(sent.at(-1).text, /20 pieces.*RM56.*RM6.*over budget/);
  await msg("Pilih 1.");
  const picked = sent.at(-1);
  assert.doesNotMatch(picked.caption ?? picked.text, /Links published by Ah Bakes/);
  assert.match(picked.caption ?? picked.text, /hasn’t connected a seller bot/);
  await tap(picked, "shop_links");
  const links = sent.at(-1);
  assert.match(links.text, /BOH Tea/);
  await tap(links, "profile");
  assert.match(sent.at(-1).text, /Ah Bakes/);
  await msg("Dua kotak RM56 boleh?");
  assert.match(sent.at(-1).text, /fits your RM56/);
  await msg("2 packs under RM56");
  assert.match(sent.at(-1).text, /stay below/);
  await msg("/find somethingunlisted");
  assert.match(sent.at(-1).text, /No products/);
  assert.ok(calls.every(([name]) => name !== "contact_seller_bot"));
});

test("buttons require the original buyer, message, current menu and lifetime", async () => {
  let now = 10, picks = 0;
  const product = { product_id: "p1", terms_version: "t1", name: "Cookie" };
  const result = data => ({ structuredContent: data, content: [{ type: "text", text: "Cookie" }] });
  const { sent, tap, msg } = harness(async name => {
    if (name === "search_products") return result({ products: [product] });
    picks++;
    return result({ status: "selected", product, seller_bot: { status: "unconfigured" } });
  }, () => now);
  await msg("/browse", 12, "group");
  assert.equal(sent.length, 0);
  await msg("/browse");
  const first = sent.at(-1);
  await tap(first, "pick0", 99);
  await tap(first, "pick0", 12, { message_id: first.message_id + 1 });
  await tap(first, "pick0", 12, { from: { id: 55, is_bot: true } });
  await msg("/browse");
  const current = sent.at(-1);
  await tap(first, "pick0");
  now += 21 * 60_000;
  await tap(current, "pick0");
  assert.equal(picks, 0);
});

test("a seller enquiry requires a selected item and its labelled button; retries use the same key", async () => {
  const item = { name: "Cookie", product_id: "p", terms_version: "first" };
  let available = true, version = "first";
  const enquiries = [];
  const result = (data, text = "Result") => ({ structuredContent: data, content: [{ type: "text", text }] });
  const { sent, msg, tap } = harness(async (name, args) => {
    if (name === "search_products") return result({ products: [item] });
    if (!available) return result({ status: "unavailable" });
    if (args.seen_terms_version !== version) return result({ status: "review_terms", products: [{ ...item, terms_version: version }] }, "Review the new terms");
    if (name === "select_product") return { ...result({ status: "selected", product: { ...item, terms_version: version }, seller_bot: { status: "available" } }),
      _meta: { "wakilku/contact-buttons": { pickup: "widget-pickup", pickup_request_id: "request-pickup" } } };
    assert.equal(name, "contact_seller_bot");
    enquiries.push(args);
    return result({ status: enquiries.length === 1 ? "unconfirmed" : "acknowledged" });
  });
  await msg("/browse");
  const old = sent.at(-1);
  version = "second";
  await tap(old, "pick0");
  const revised = sent.at(-1);
  assert.match(revised.text, /new terms/);
  await tap(revised, "pick0");
  const selected = sent.at(-1);
  assert.equal(enquiries.length, 0);
  await tap(selected, "pickup");
  await tap(selected, "pickup");
  assert.deepEqual(enquiries[0], enquiries[1]);
  assert.equal(enquiries[0].confirmed, true);
  assert.equal(enquiries[0].seen_terms_version, "second");
  assert.equal(enquiries[0].topic, "pickup");
  available = false;
  await tap(selected, "pickup");
  await tap(selected, "pickup");
  assert.equal(enquiries.length, 2);
  assert.match(sent.at(-1).text, /expired/);
});

test("polling confirms processed updates; PNG and JPEG photos and the keyboard use Telegram multipart fields", async () => {
  const controller = new AbortController();
  const offsets = [], ids = [];
  await poll({ signal: controller.signal, handle: async update => ids.push(update.update_id),
    api: async (method, payload) => {
      assert.equal(method, "getUpdates");
      offsets.push(payload.offset);
      if (offsets.length === 1) return [{ update_id: 20 }, { update_id: 21 }];
      controller.abort(); return [];
    } });
  assert.deepEqual(ids, [20, 21]);
  assert.deepEqual(offsets, [undefined, 22]);
  const uploads = [];
  const api = telegramApi("123:" + "x".repeat(35), new AbortController().signal, async (url, opts) => {
    assert.equal(new URL(url).hostname, "api.telegram.org");
    assert.equal(opts.redirect, "error");
    const photo = opts.body.get("photo");
    uploads.push([photo.type, photo.name]);
    assert.equal(opts.body.get("caption"), "Matcha Cookies");
    assert.deepEqual(JSON.parse(opts.body.get("reply_markup")), { inline_keyboard: [] });
    return Response.json({ ok: true, result: { message_id: 2 } });
  });
  for (const photo of ["/9j/", "iVBORw0KGgo="]) {
    assert.equal((await api("sendPhoto", { chat_id: 12, photo, caption: "Matcha Cookies", reply_markup: { inline_keyboard: [] } })).message_id, 2);
  }
  assert.deepEqual(uploads, [["image/jpeg", "product-card.jpg"], ["image/png", "product-list.png"]]);
});
