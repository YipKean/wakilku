import assert from "node:assert/strict";
import test from "node:test";
import { createTelegramCommerce } from "./commerce.mjs";

const shopId = "11111111-1111-4111-8111-111111111111";
const botId = "987654321";

function fixture(overrides = {}) {
  const calls = { actors: [], sellers: [], buyers: [], receipts: [], decisions: [], sends: [] };
  const adapter = createTelegramCommerce({
    botId,
    resolveActor: async actor => {
      calls.actors.push(actor);
      if (actor.botId !== botId) return null;
      if (actor.chatId === "1001" && actor.senderId === "1001") return { shopId, actorId: "mapped-" + actor.senderId, role: "seller" };
      if (actor.chatId === "2002" && actor.senderId === "2002") return { shopId, actorId: "mapped-" + actor.senderId, role: "buyer" };
      return null;
    },
    screen: async () => ({ route: "continue_untrusted" }),
    sellerHandler: async input => {
      calls.sellers.push(input);
      return { reply: "Review", callback: { action: "approve_exception", revision: 7,
        productId: "22222222-2222-4222-8222-222222222222" } };
    },
    buyerHandler: async input => { calls.buyers.push(input); return { reply: "Buyer reply" }; },
    receiptHandler: async input => { calls.receipts.push(input); return { reply: "Review queued" }; },
    sellerDecision: async input => { calls.decisions.push(input); return { ok: true }; },
    transcribe: async fileId => fileId,
    send: async payload => { calls.sends.push(payload); return { status: "confirmed", messageId: 7 }; },
    currentRevision: async () => 7,
    ...overrides,
  });
  const msg = (update_id, chatId, senderId, fields = {}) => ({ update_id, message: {
    message_id: update_id, chat: { id: chatId, type: "private" },
    from: { id: senderId, is_bot: false }, ...fields,
  } });
  return { adapter, calls, msg };
}

test("normalizes polled private updates and resolves shop and role from trusted configuration", async () => {
  const { adapter, calls, msg } = fixture();
  const result = await adapter.handlePolledUpdate(msg(1, 2002, 2002, { text: "cookies" }));
  assert.equal(result.status, "buyer_replied");
  assert.equal(calls.buyers[0].context.shopId, shopId);
  assert.equal(calls.buyers[0].context.role, "buyer");
  assert.deepEqual(calls.actors[0], { botId, chatId: "2002", senderId: "2002" });
});

test("groups, forwarded messages, bots, unmapped identities and payment claims are rejected", async () => {
  const { adapter, calls, msg } = fixture();
  const group = msg(2, -1001, 1001, { text: "buy", chat: { id: -1001, type: "supergroup" } });
  const forwarded = msg(3, 2002, 2002, { text: "buy", forward_origin: { type: "user" } });
  const botMessage = msg(4, 2002, 2002, { text: "buy", from: { id: 2002, is_bot: true } });
  const payment = { update_id: 5, message: { chat: { id: 2002, type: "private" },
    from: { id: 2002, is_bot: false }, successful_payment: { total_amount: 100 } } };
  for (const update of [group, forwarded, botMessage, payment])
    assert.equal((await adapter.handlePolledUpdate(update)).status, "rejected");
  assert.equal(calls.buyers.length, 0);
  assert.equal(calls.actors.length, 0);
});

test("real photo receipt is review-only, never treated as payment", async () => {
  const { adapter, calls, msg } = fixture();
  const receipt = await adapter.handlePolledUpdate(msg(6, 2002, 2002, {
    photo: [{ file_id: "small" }, { file_id: "large" }],
  }));
  assert.equal(receipt.status, "receipt_review_only");
  assert.equal(calls.receipts[0].receiptRef, "large");
  assert.equal(calls.receipts[0].purpose, "review_only");
  assert.equal(Object.hasOwn(calls.receipts[0], "paymentStatus"), false);
});

test("callbacks require the generated callback, private mapped sender, and deduplicate update IDs", async () => {
  const { adapter, calls, msg } = fixture();
  const reply = await adapter.handlePolledUpdate(msg(7, 1001, 1001, { text: "Review draft" }));
  const callbackMessage = { message_id: 7, chat: { id: 1001, type: "private" },
    from: { id: 987654321, is_bot: true } };
  const forged = await adapter.handlePolledUpdate({ update_id: 8, callback_query: {
    id: "forged", from: { id: 1001, is_bot: false }, message: callbackMessage,
    data: "33333333-3333-4333-8333-333333333333",
  } });
  assert.equal(forged.reason, "invalid_callback");
  const callback = id => ({ update_id: id, callback_query: {
    id: `query-${id}`, from: { id: 1001, is_bot: false },
    message: callbackMessage,
    data: reply.callbackId,
  } });
  const wrongMessage = structuredClone(callback(50));
  wrongMessage.callback_query.message.message_id = 42;
  assert.equal((await adapter.handlePolledUpdate(wrongMessage)).reason, "invalid_callback");
  const decision = await adapter.handlePolledUpdate(callback(9));
  assert.equal(decision.status, "simulated_seller_decision");
  assert.equal(calls.decisions[0].context.shopId, shopId);
  assert.equal((await adapter.handlePolledUpdate(callback(10))).reason, "invalid_callback");

  const update = msg(11, 2002, 2002, { text: "cookies" });
  const [first, duplicate] = await Promise.all([
    adapter.handlePolledUpdate(update), adapter.handlePolledUpdate(update),
  ]);
  assert.deepEqual(duplicate, first);
  assert.equal(calls.buyers.length, 1);
});
