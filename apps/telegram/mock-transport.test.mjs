import assert from "node:assert/strict";
import test from "node:test";
import { createTelegramMock } from "./mock-transport.mjs";

const base = { bot_id: "wakilku-demo-bot", chat_type: "private" };

function harness(overrides = {}) {
  const calls = {
    screen: [],
    seller: [],
    buyer: [],
    receipts: [],
    decisions: [],
    transcriptions: [],
    sends: [],
  };
  const { send: sendOverride, ...otherOverrides } = overrides;
  const deps = {
    screen: async (source, text) => {
      calls.screen.push({ source, text });
      return { route: "continue_untrusted" };
    },
    sellerHandler: async (input) => {
      calls.seller.push(input);
      return {
        reply: "Seller draft prepared.",
        callback: {
          action: "confirm_import",
          revision: 7,
          productId: "22222222-2222-4222-8222-222222222222",
        },
      };
    },
    buyerHandler: async (input) => {
      calls.buyer.push(input);
      return { reply: "T3 buyer response." };
    },
    receiptHandler: async (input) => {
      calls.receipts.push(input);
      return { reply: "Receipt queued for manual review." };
    },
    sellerDecision: async (input) => {
      calls.decisions.push(input);
      return { ok: true, reply: "Simulated decision only." };
    },
    transcribe: async (ref) => {
      calls.transcriptions.push(ref);
      return "RM28 for ten pieces";
    },
    send: async (payload) => {
      calls.sends.push(payload);
      return sendOverride ? sendOverride(payload) : { status: "confirmed" };
    },
    currentRevision: async () => 7,
    ...otherOverrides,
  };
  return { calls, mock: createTelegramMock(deps) };
}

const seller = { ...base, chat_id: "seller-private-chat", sender_id: "seller-demo-user" };
const buyer = { ...base, chat_id: "buyer-private-chat", sender_id: "buyer-demo-user" };

test("seller and buyer contexts come from private preset mapping and buyer routes to T3 stub", async () => {
  const { calls, mock } = harness();
  const buyerResult = await mock.dispatch(mock.source, {
    ...buyer,
    update_id: 1,
    text: "cookies under RM30",
  });
  assert.equal(buyerResult.acknowledged, true);
  assert.equal(calls.buyer[0].context.role, "buyer");
  assert.equal(calls.buyer[0].context.shopId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.seller.length, 0);
  assert.equal(calls.buyer[0].text, "cookies under RM30");
  const reused = await mock.dispatch(mock.source, { ...buyer, update_id: 1, text: "cookies under RM20" });
  assert.equal(reused.reason, "update_id_reused");
  const spoofedReuse = await mock.dispatch(mock.source, {
    ...buyer,
    update_id: 1,
    role: "seller",
    text: "publish",
  });
  assert.equal(spoofedReuse.reason, "caller_context_forbidden");
});

test("untrusted source, spoofed roles, unknown senders and shared chats are denied", async () => {
  const { mock } = harness();
  assert.equal((await mock.dispatch({}, { ...seller, update_id: 2, text: "hi" })).reason, "untrusted_source");
  assert.equal(
    (await mock.dispatch(mock.source, { ...buyer, update_id: 3, role: "seller", text: "publish" })).reason,
    "caller_context_forbidden",
  );
  assert.equal(
    (await mock.dispatch(mock.source, { ...seller, update_id: 4, chat_type: "group", text: "approve" }))
      .reason,
    "private_chat_required",
  );
  assert.equal(
    (await mock.dispatch(mock.source, { ...seller, update_id: 5, sender_id: "forged", text: "approve" }))
      .reason,
    "unmapped_private_sender",
  );
});

test("screen hold and block never invoke handlers", async () => {
  for (const route of ["hold", "block"]) {
    const { calls, mock } = harness({ screen: async () => ({ route }) });
    const result = await mock.dispatch(mock.source, {
      ...seller,
      update_id: route === "hold" ? 6 : 7,
      text: "text",
    });
    assert.equal(result.status, route === "block" ? "blocked" : "held");
    assert.equal(calls.seller.length, 0);
  }
});

test("concurrent duplicate updates execute once and acknowledgement needs confirmed send", async () => {
  let release;
  const { calls, mock } = harness({
    sellerHandler: async (input) => {
      calls.seller.push(input);
      await new Promise((resolve) => {
        release = resolve;
      });
      return { reply: "Draft ready." };
    },
  });
  const update = { ...seller, update_id: 8, text: "Prepare listing." };
  const first = mock.dispatch(mock.source, update);
  while (!release) await new Promise((resolve) => setImmediate(resolve));
  const duplicate = mock.dispatch(mock.source, update);
  release();
  const [one, two] = await Promise.all([first, duplicate]);
  assert.deepEqual(two, one);
  assert.equal(calls.seller.length, 1);

  const ambiguousHarness = harness({ send: async () => ({ status: "ambiguous" }) });
  const ambiguous = await ambiguousHarness.mock.dispatch(ambiguousHarness.mock.source, {
    ...buyer,
    update_id: 9,
    text: "cookies",
  });
  assert.equal(ambiguous.delivery, "unresolved");
  assert.equal(ambiguous.acknowledged, false);
  assert.equal(ambiguousHarness.calls.sends.length, 1);
  assert.equal(
    (
      await ambiguousHarness.mock.dispatch(ambiguousHarness.mock.source, {
        ...buyer,
        update_id: 9,
        text: "cookies",
      })
    ).delivery,
    "unresolved",
  );
  assert.equal(ambiguousHarness.calls.sends.length, 1);
});

test("voice is transcribed then screened; a buyer receipt reference is review-only", async () => {
  const { calls, mock } = harness();
  await mock.dispatch(mock.source, {
    ...seller,
    update_id: 10,
    type: "voice",
    voice_ref: "synthetic-voice-1",
  });
  assert.deepEqual(calls.transcriptions, ["synthetic-voice-1"]);
  assert.deepEqual(calls.screen[0], { source: "seller", text: "RM28 for ten pieces" });
  assert.equal(calls.seller[0].text, "RM28 for ten pieces");

  const receipt = await mock.dispatch(mock.source, {
    ...buyer,
    update_id: 11,
    type: "receipt",
    receipt_ref: "synthetic-receipt-1",
  });
  assert.equal(receipt.status, "receipt_review_only");
  assert.deepEqual(calls.receipts[0], {
    receiptRef: "synthetic-receipt-1",
    purpose: "review_only",
    context: {
      role: "buyer",
      chatId: "buyer-private-chat",
      senderId: "buyer-demo-user",
      shopId: "11111111-1111-4111-8111-111111111111",
    },
  });
  assert.equal(calls.screen.length, 1);
});

test("seller callbacks are single use, private, revision bound and only simulate a decision", async () => {
  let now = 100;
  const { calls, mock } = harness({ now: () => now });
  const reply = await mock.dispatch(mock.source, { ...seller, update_id: 12, text: "Review this draft." });
  assert.equal(reply.acknowledged, true);
  const callbackId = reply.callbackId;
  const shared = await mock.dispatch(mock.source, {
    ...seller,
    update_id: 13,
    chat_type: "group",
    type: "callback",
    callback_id: callbackId,
  });
  assert.equal(shared.reason, "private_chat_required");
  const buyerCallback = await mock.dispatch(mock.source, {
    ...buyer,
    update_id: 131,
    type: "callback",
    callback_id: callbackId,
  });
  assert.equal(buyerCallback.reason, "invalid_callback");
  const callback = await mock.dispatch(mock.source, {
    ...seller,
    update_id: 14,
    type: "callback",
    callback_id: callbackId,
  });
  assert.equal(callback.status, "simulated_seller_decision");
  assert.equal(calls.decisions[0].action, "confirm_import");
  assert.equal(calls.decisions[0].revision, 7);
  assert.equal(calls.decisions[0].context.actorId, "seller-demo-user");
  assert.equal(
    (
      await mock.dispatch(mock.source, {
        ...seller,
        update_id: 15,
        type: "callback",
        callback_id: callbackId,
      })
    ).reason,
    "invalid_callback",
  );

  const expiring = await mock.dispatch(mock.source, { ...seller, update_id: 16, text: "Another draft." });
  now += 5 * 60 * 1000;
  assert.equal(
    (
      await mock.dispatch(mock.source, {
        ...seller,
        update_id: 17,
        type: "callback",
        callback_id: expiring.callbackId,
      })
    ).reason,
    "invalid_callback",
  );
  assert.equal(calls.decisions.length, 1);

  const exceptionHarness = harness({
    sellerHandler: async () => ({
      reply: "Offer escalation.",
      callback: {
        action: "approve_exception",
        revision: 7,
        productId: "22222222-2222-4222-8222-222222222222",
      },
    }),
  });
  const offer = await exceptionHarness.mock.dispatch(exceptionHarness.mock.source, {
    ...seller,
    update_id: 28,
    text: "Review offer.",
  });
  const decision = await exceptionHarness.mock.dispatch(exceptionHarness.mock.source, {
    ...seller,
    update_id: 29,
    type: "callback",
    callback_id: offer.callbackId,
  });
  assert.equal(decision.action, "approve_exception");
  assert.equal(exceptionHarness.calls.decisions[0].productId, "22222222-2222-4222-8222-222222222222");
});

test("callbacks reject stale revisions, forged action fields, and failed seller decisions", async () => {
  const staleHarness = harness({ currentRevision: async () => 8 });
  const reply = await staleHarness.mock.dispatch(staleHarness.mock.source, {
    ...seller,
    update_id: 20,
    text: "Review this draft.",
  });
  const stale = await staleHarness.mock.dispatch(staleHarness.mock.source, {
    ...seller,
    update_id: 21,
    type: "callback",
    callback_id: reply.callbackId,
  });
  assert.equal(stale.reason, "stale_callback");
  assert.equal(staleHarness.calls.decisions.length, 0);

  const forged = await staleHarness.mock.dispatch(staleHarness.mock.source, {
    ...seller,
    update_id: 22,
    type: "callback",
    callback_id: reply.callbackId,
    action: "reject_import",
  });
  assert.equal(forged.reason, "caller_context_forbidden");

  const failedHarness = harness({
    sellerDecision: async (input) => {
      failedHarness.calls.decisions.push(input);
      return { status: "rejected", reply: "Rejected by simulated decision." };
    },
  });
  const pending = await failedHarness.mock.dispatch(failedHarness.mock.source, {
    ...seller,
    update_id: 23,
    text: "Review this draft.",
  });
  const denied = await failedHarness.mock.dispatch(failedHarness.mock.source, {
    ...seller,
    update_id: 24,
    type: "callback",
    callback_id: pending.callbackId,
  });
  assert.equal(denied.status, "simulated_seller_decision_rejected");
  assert.equal(denied.acknowledged, false);
  assert.equal(failedHarness.calls.sends.length, 1);
});

test("receipt references are buyer-only review requests; empty and unknown inputs are rejected", async () => {
  const { calls, mock } = harness();
  assert.equal(
    (
      await mock.dispatch(mock.source, {
        ...buyer,
        update_id: 25,
        type: "receipt",
        receipt_ref: "synthetic-receipt-1",
      })
    ).status,
    "receipt_review_only",
  );
  assert.equal(calls.receipts[0].context.role, "buyer");
  assert.equal(
    (await mock.dispatch(mock.source, { ...buyer, update_id: 26, type: "receipt", receipt_ref: " " })).reason,
    "invalid_reference",
  );
  assert.equal(
    (await mock.dispatch(mock.source, { ...buyer, update_id: 27, type: "other", text: "text" })).reason,
    "unsupported_update_type",
  );
  assert.equal(calls.buyer.length, 0);
});

test("delivery acknowledgement requires explicit confirmation and no contact callback is issued to buyers", async () => {
  const { calls, mock } = harness({ send: async () => ({}) });
  const result = await mock.dispatch(mock.source, { ...buyer, update_id: 18, text: "Instagram kedai?" });
  assert.equal(result.acknowledged, false);
  assert.equal(result.delivery, "unresolved");
  assert.equal(calls.sends[0].callbackId, null);
});
