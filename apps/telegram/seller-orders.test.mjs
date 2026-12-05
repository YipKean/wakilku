import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createSellerBot } from "./seller-bot.mjs";
import { orderWindow, sellerOrderReader } from "./seller-orders.mjs";

const shop = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const now = Date.parse("2026-12-06T01:07:53Z");
const range = orderWindow(now);
const order = { business_id: shop, order_id: other, placed_at: range.from, currency: "MYR", total_sen: 2805 };
const data = { business_id: shop, ...range, count: 1, orders: [order] };

async function reader(t) {
  const folder = await mkdtemp(join(tmpdir(), "seller-orders-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const session = join(folder, "seller.curl");
  const token = "Bearer " + "a".repeat(64);
  await writeFile(session, `header = "Authorization: ${token}"\n`);
  const env = { WAKILKU_SELLER_SESSION_FILE: session, WAKILKU_SELLER_SHOP_ID: shop, WAKILKU_SELLER_ORDERS_PATH: "/v1/seller/orders" };
  return (result, status = 200) => sellerOrderReader(env, async (url, init) => {
    assert.equal(url.origin, "http://127.0.0.1:8790");
    assert.equal(url.pathname, "/v1/seller/orders");
    assert.deepEqual(Object.fromEntries(url.searchParams), { ...range, limit: "10" });
    assert.equal(init.headers.authorization, token);
    assert.equal(init.redirect, "error");
    return Response.json({ success: true, data: result }, { status });
  })(range);
}

test("report confirms the shop, window and order totals and discards customer data", async t => {
  const read = await reader(t);
  const reply = await read({ ...data, orders: [{ ...order, buyer_name: "Private buyer" }] });
  assert.match(reply, /Buyer orders placed · 1/);
  assert.match(reply, /RM28\.05/);
  assert.doesNotMatch(reply, /Private buyer|paid/i);
  assert.match(await read({ ...data, count: 0, orders: [] }), /Buyer orders placed · 0/);
  for (const bad of [{ business_id: other }, { until: range.from }, { count: 0 }, { orders: [] },
    ...[{ business_id: other }, { placed_at: range.until }, { total_sen: -1 }, { order_id: "enquiry" }].map(o => ({ orders: [{ ...order, ...o }] }))])
    await assert.rejects(read({ ...data, ...bad }), /invalid_order_summary/);
  await assert.rejects(read(data, 403), /orders_unavailable/);
  assert.equal(sellerOrderReader({}), null);
  assert.throws(() => sellerOrderReader({ WAKILKU_SELLER_ORDERS_PATH: "https://elsewhere.invalid/" }));
});

const sellerId = 456;
function telegram(readOrders) {
  const calls = [];
  const bot = createSellerBot({ token: "123:" + "x".repeat(32), sellerId, readOrders, now: () => now,
    fetchImpl: async (url, { body }) => {
      const path = new URL(url).pathname.split("/").at(-1);
      calls.push({ path, ...JSON.parse(body) });
      return Response.json({ ok: true, result: path === "getUpdates" ? [] : true });
    } });
  let id = 0;
  const say = (text, extra) => bot.handleUpdate({ update_id: ++id, message: {
    text, chat: { type: "private", id: sellerId }, from: { id: sellerId, is_bot: false }, ...extra,
  } });
  return { bot, say, calls };
}

test("the registered /orders command only reads from the configured seller's private chat", async () => {
  const reads = [];
  const { bot, say, calls } = telegram(async period => { reads.push(period); return "Order report"; });
  await bot.start({ signal: AbortSignal.abort() });
  const registration = calls.find(c => c.path === "setMyCommands");
  assert.ok(registration.commands.some(c => c.command === "orders"));
  assert.deepEqual(registration.scope, { type: "chat", chat_id: sellerId });
  for (const extra of [{ chat: { type: "group", id: sellerId } }, { from: { id: 457, is_bot: false } }, { forward_origin: {} }])
    await say("/orders", extra);
  await say("/orders other-shop");
  assert.deepEqual(reads, []);
  await say("/orders@SellerBot");
  assert.deepEqual(reads, [range]);
  assert.equal(calls.at(-1).text, "Order report");
  assert.equal(calls.at(-1).chat_id, sellerId);
});

test("missing or failed order reads never become zero-order reports", async () => {
  for (const source of [null, async () => { throw new Error("private diagnostic"); }]) {
    const { calls, say } = telegram(source);
    await say("/orders");
    assert.match(calls[0].text, /unavailable|Could not load/);
    assert.doesNotMatch(calls[0].text, /private diagnostic|0 orders/);
  }
});

test("the local request report reads the seller list and counts only the requested day", async t => {
  const folder = await mkdtemp(join(tmpdir(), "seller-requests-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const session = join(folder, "seller.curl");
  await writeFile(session, 'header = "Authorization: Bearer ' + "b".repeat(64) + '"\n');
  const row = { id: other, business_id: shop, status: "requested", created_at: range.from, total_minor: 5600, currency: "MYR" };
  const read = sellerOrderReader({ WAKILKU_SELLER_SESSION_FILE: session, WAKILKU_SELLER_SHOP_ID: shop }, async url => {
    assert.equal(url.pathname + url.search, "/v1/seller/order-requests");
    return Response.json({ success: true, data: { order_requests: [row, { ...row, created_at: range.until }] } });
  });
  assert.match(await read(range), /Buyer order requests · 1[\s\S]*RM56\.00/);
  row.business_id = other;
  await assert.rejects(read(range), /invalid_order_summary/);
});
