import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { ahBakesConfig } from "../../../apps/telegram/ah-bakes-local.mjs";
import { openSellerInbox } from "../../seller-agent/enquiry-inbox.mjs";
import { createEnquiryReceiver } from "../../seller-agent/enquiries.mjs";
import { createSellerBot } from "../../../apps/telegram/seller-bot.mjs";
import { createBuyer } from "./buyer.mjs";
import { localCatalogue, connectCatalogue } from "./bot.mjs";
import { pickupRoute } from "./pickup-route.mjs";

const buyerBotId = 1001, sellerBotId = 1002, sellerId = 1003;
const user = id => ({ id, is_bot: false });
const bot = id => ({ id, is_bot: true });
const chat = id => ({ id, type: "private" });

test("two Ah Bakes buyers receive only their own pickup answer across restarts and retries", async t => {
  const dir = await mkdtemp(join(tmpdir(), "wakilku-pickup-e2e-"));
  const cfg = ahBakesConfig(dir);
  let receiver, routes, client, demo, endpoint;
  t.after(async () => {
    routes?.close(); await client?.close(); demo?.server.closeAllConnections(); demo?.server.close();
    await receiver?.close(); await rm(dir, { recursive: true, force: true });
  });
  async function startInbox(port = 0) {
    receiver = createEnquiryReceiver({ shopId: cfg.shop, dbPath: cfg.inbox, cataloguePath: cfg.catalogue, pickupSecret: cfg.secret });
    const address = await receiver.listen(port);
    endpoint = "http://127.0.0.1:" + address.port + "/telegram/pickup";
    return address.port;
  }
  const port = await startInbox();
  demo = await localCatalogue({ ...cfg.env, WAKILKU_SELLER_BOT_URL: endpoint.replace("/telegram/pickup", "/enquiries") });
  client = await connectCatalogue(demo.url);
  const buyerMessages = [], sellerMessages = [];
  let sequence = 20, loseAckFor;
  async function buyerApi(method, payload) {
    if (method === "answerCallbackQuery") return true;
    const message = { ...payload, message_id: ++sequence, from: bot(buyerBotId), chat: chat(payload.chat_id) };
    buyerMessages.push(message);
    if (payload.reply_parameters && loseAckFor === payload.chat_id) throw new Error("Simulated loss after acceptance");
    return message;
  }
  const startBuyer = () => {
    routes = pickupRoute({ path: cfg.env.WAKILKU_PICKUP_ROUTE_DB, endpoint, secret: cfg.secret, shopId: cfg.shop, botId: buyerBotId, api: buyerApi });
    return createBuyer({ botId: buyerBotId, api: buyerApi, pickups: routes,
      callTool: (name, args, meta) => client.callTool({ name, arguments: args, _meta: meta }) });
  };
  let buyer = startBuyer();
  const message = (id, text) => ({ message_id: ++sequence, chat: chat(id), from: user(id), text });
  const say = (id, text) => buyer({ message: message(id, text) });
  const last = id => buyerMessages.filter(m => m.chat.id === id).at(-1);
  const tap = (id, card, label) => buyer({ callback_query: { id: "tap", from: user(id), message: card,
    data: card.reply_markup.inline_keyboard.flat().find(b => b.text === label).callback_data } });
  async function ask(id, text) {
    await say(id, "/browse");
    await tap(id, last(id), "Choose this product");
    const question = message(id, "/pickup " + text);
    await buyer({ message: question });
    const card = last(id);
    assert.match(card.text, /Ah Bakes about Matcha Cookies/);
    await tap(id, card, "Send pickup question");
    await tap(id, card, "Send pickup question");
    assert.match(last(id).text, /reached Ah Bakes/);
    return question.message_id;
  }
  const sunday = await ask(2001, "Can I collect on Sunday?");
  const friday = await ask(2002, "Is Friday evening available?");
  const storefront = openSellerInbox(cfg.inbox);
  try {
    const owner = { businessId: cfg.shop, actorId: "fixture-owner" };
    const { entries } = storefront.list(owner);
    assert.equal(entries.length, 2);
    assert.ok(entries.every(row => row.product_id === cfg.item.product_id && row.topic === "pickup"));
    assert.equal(storefront.list({ businessId: randomUUID() }).entries.length, 0);
    assert.ok(storefront.markHandled(owner, entries[0].request_id).handled_at);
  } finally {
    storefront.close();
  }
  await say(2003, "/pickups");
  assert.match(last(2003).text, /no saved pickup/);

  const wrongKey = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  assert.equal(wrongKey.status, 401);
  const request = randomUUID();
  const wrongShop = await fetch(endpoint, { method: "POST",
    headers: { Authorization: "Bearer " + cfg.secret, "Idempotency-Key": request, "Content-Type": "application/json" },
    body: JSON.stringify({ type: "product_enquiry", request_id: request, business_id: randomUUID(), product_id: cfg.item.product_id,
      terms_version: cfg.item.terms_version, topic: "pickup", question: "Can I collect?" }) });
  assert.equal(wrongShop.status, 400);

  let getUpdates;
  function sellerBot() {
    return createSellerBot({ token: sellerBotId + ":" + "x".repeat(35), sellerId, pickups: receiver.pickups,
      fetchImpl: async (url, opts) => {
        const method = String(url).split("/").at(-1), payload = JSON.parse(opts.body);
        if (method === "getUpdates") return Response.json({ ok: true, result: getUpdates(payload) });
        if (method !== "sendMessage") return Response.json({ ok: true, result: true });
        const msg = { ...payload, chat: chat(payload.chat_id), from: bot(sellerBotId), date: 1, message_id: ++sequence };
        sellerMessages.push(msg);
        return Response.json({ ok: true, result: msg });
      } });
  }
  async function runSeller(backlog = []) {
    const controller = new AbortController();
    getUpdates = ({ timeout }) => { if (timeout === 0) return backlog; controller.abort(); return []; };
    await sellerBot().start({ signal: controller.signal });
  }
  await runSeller();
  const prompts = sellerMessages.filter(m => m.reply_markup?.force_reply);
  assert.equal(prompts.length, 2);
  assert.ok(prompts.every(m => m.chat.id === sellerId && m.text.includes("Matcha Cookies")));
  const first = prompts.find(m => m.text.includes("Sunday")), second = prompts.find(m => m.text.includes("Friday"));
  const response = (id, prompt, text) => ({ update_id: ++sequence, message: { ...message(id, text), reply_to_message: prompt } });
  await sellerBot().handleUpdate(response(2003, first, "Wrong sender"));
  await routes.drain();
  assert.equal(buyerMessages.filter(m => m.reply_parameters).length, 0);

  // Telegram buffered the replies while the seller was offline. Recover them against the original prompt IDs.
  await receiver.close(); receiver = undefined;
  await startInbox(port);
  const replies = [response(sellerId, second, "Friday after 6 pm works."), response(sellerId, first, "Sunday at 10 am works.")];
  await runSeller(replies);
  await runSeller([response(sellerId, first, "A second reply must not replace the first.")]);
  routes.close(); buyer = startBuyer();
  loseAckFor = 2002;
  await routes.drain(); await routes.drain();
  const sentAnswers = buyerMessages.filter(m => m.reply_parameters).sort((a, b) => a.chat.id - b.chat.id);
  assert.equal(sentAnswers.length, 2);
  assert.deepEqual(sentAnswers.map(m => [m.chat.id, m.reply_parameters.message_id]), [[2001, sunday], [2002, friday]]);
  assert.match(sentAnswers[0].text, /Seller’s answer: Sunday at 10 am works\./);
  assert.doesNotMatch(sentAnswers[0].text, /Friday/);
  assert.match(sentAnswers[1].text, /Seller’s answer: Friday after 6 pm works\./);
  assert.doesNotMatch(sentAnswers[1].text, /Sunday/);
  routes.close(); buyer = startBuyer(); await routes.drain();
  assert.equal(buyerMessages.filter(m => m.reply_parameters).length, 2);
  await say(2002, "/pickups");
  assert.match(last(2002).text, /Friday after 6 pm works/);
  await say(2003, "/pickups");
  assert.match(last(2003).text, /no saved pickup/);

  // The standard pickup button works directly from the locally linked product.
  await say(2004, "/browse");
  await tap(2004, last(2004), "Choose this product");
  const card = last(2004);
  await tap(2004, card, "Ask seller about pickup");
  await runSeller();
  const generic = sellerMessages.at(-1);
  assert.match(generic.text, /Where and when can I pick up this item/);
  await sellerBot().handleUpdate(response(sellerId, generic, "Collect at the counter from 9 am."));
  await routes.drain();
  assert.equal(last(2004).reply_parameters.message_id, card.message_id);
  assert.match(last(2004).text, /Collect at the counter from 9 am/);
});
