import test from "node:test";
import assert from "node:assert/strict";
import { createSellerBot } from "./seller-bot.mjs";

test("Ya edits only the quoted price, even with a duplicate update and an old review button", async () => {
  const seller = { id: 41, is_bot: false };
  const sender = { id: 123456, is_bot: true };
  const chat = { id: seller.id, type: "private" };
  const calls = [];
  let sentId = 100;
  const bot = createSellerBot({
    token: `123456:${"x".repeat(32)}`,
    sellerId: seller.id,
    fetchImpl: async (url, init) => {
      const method = new URL(url).pathname.split("/").at(-1);
      assert.ok(["sendMessage", "answerCallbackQuery"].includes(method));
      const body = JSON.parse(init.body);
      const result = method === "sendMessage" ? { message_id: ++sentId, from: sender, chat } : true;
      calls.push({ body, result });
      return Response.json({ ok: true, result });
    },
  });
  const message = (id, text, extra) => ({
    update_id: id, message: { message_id: id, from: seller, chat, text, ...extra },
  });
  await bot.handleUpdate(message(1, "Add Matcha cookie RM10 per box of 10, Oreo cookie RM15 per box of 8"));
  const original = calls.at(-1);
  const button = original.body.reply_markup.inline_keyboard[0][0].callback_data;
  await bot.handleUpdate(message(2, "Oreo RM18 ke?"));
  const question = calls.at(-1);
  assert.match(question.body.text, /RM15.*RM18/s);
  const yes = message(3, "Ya", { reply_to_message: question.result });
  await bot.handleUpdate(yes);
  const edited = calls.at(-1).body;
  assert.match(edited.text, /Matcha cookie — RM10\.00 · satu kotak · 10 biji/);
  assert.match(edited.text, /Oreo cookie — RM18\.00 · satu kotak · 8 biji/);
  assert.doesNotMatch(edited.text, /per box/);
  assert.ok(edited.reply_markup.inline_keyboard[0][0], "the edited draft still needs review");
  const afterPriceEdit = calls.length;
  await bot.handleUpdate(yes);
  assert.equal(calls.length, afterPriceEdit);
  await bot.handleUpdate({
    update_id: 4, callback_query: { id: "old-review", from: seller, data: button, message: original.result },
  });
  assert.match(calls.at(-1).body.text, /expired/i);
  await bot.handleUpdate(message(5, "/draft"));
  assert.equal(calls.at(-1).body.text, edited.text, "no revision or review change");
  assert.ok(calls.at(-1).body.reply_markup);
});
