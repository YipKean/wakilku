import assert from "node:assert/strict";
import test from "node:test";
import { createSellerBot } from "./seller-bot.mjs";

function demo({ failCallbackAck = false } = {}) {
  const seller = { id: 45678, is_bot: false };
  const chat = { id: seller.id, type: "private" };
  let updateId = 0, messageId = 0;
  const sent = [];
  const bot = createSellerBot({
    sellerId: seller.id, token: "123456:" + "x".repeat(32),
    readCatalogue: () => Promise.resolve("Published listings"),
    fetchImpl: async (url, { body }) => {
      const payload = JSON.parse(body);
      if (failCallbackAck && url.endsWith("answerCallbackQuery")) return new Response(null, { status: 400 });
      const result = url.endsWith("sendMessage") ? { ...payload, message_id: ++messageId,
        chat, from: { id: 123456, is_bot: true } } : true;
      sent.push({ ...payload, message: result });
      return Response.json({ ok: true, result });
    },
  });
  return {
    async say(text) {
      await bot.handleUpdate({ update_id: ++updateId, message: { message_id: updateId, from: seller, chat, text } });
      return sent.at(-1);
    },
    async tap(prompt, label) {
      const button = prompt.reply_markup.inline_keyboard.flat().find(b => b.text === label);
      assert.ok(button, label);
      await bot.handleUpdate({ update_id: ++updateId, callback_query: {
        id: String(updateId), from: seller, message: prompt.message, data: button.callback_data,
      } });
      return sent.at(-1);
    },
  };
}

test("catalogue browsing, unknown commands and Keep draft preserve the pending seller question", async () => {
  const bot = demo();
  await bot.say("Add Oreo cookie");
  const menu = await bot.say("/menu");
  assert.equal((await bot.tap(menu, "View catalogue")).text, "Published listings");
  assert.match((await bot.tap(menu, "View draft")).text, /Oreo cookie/);
  assert.match((await bot.say("/typo")).text, /menu/);
  await bot.tap(await bot.say("/reset"), "Keep draft");
  await bot.say("RM18");
  assert.match((await bot.say("/draft")).text, /Oreo cookie — RM18\.00/);
});

test("a reset requested before a draft edit cannot clear the later revision", async () => {
  const bot = demo();
  await bot.say("Add Oreo cookie");
  const reset = await bot.say("/reset");
  await bot.say("RM18");
  assert.match((await bot.tap(reset, "Clear draft")).text, /expired/i);
  assert.match((await bot.say("/draft")).text, /Oreo cookie — RM18\.00/);
});

test("a clear survives a rejected Telegram button acknowledgement", async () => {
  const bot = demo({ failCallbackAck: true });
  await bot.say("Choco cookie RM10 per bag of 5");
  const prompt = await bot.say("/reset");
  assert.match((await bot.tap(prompt, "Clear draft")).text, /draft.*cleared/i);
  assert.match((await bot.say("/draft")).text, /No draft yet/);
});

test("clearing a reviewed draft invalidates old buttons and an empty draft stays readable", async () => {
  const bot = demo();
  const review = await bot.say("Choco cookie RM10 per bag of 5");
  await bot.tap(review, "Confirm draft (local)");
  const menu = await bot.say("/menu");
  const prompt = await bot.say("/reset");
  const cleared = await bot.tap(prompt, "Clear draft");
  const revision = /Clear draft revision (\d+)/.exec(prompt.text)?.[1];
  assert.ok(revision);
  assert.equal(cleared.text, `Draft revision ${revision} cleared. No draft yet. Send a product name.`);
  assert.match((await bot.say("/draft")).text, /No draft yet/);
  assert.match((await bot.tap(review, "Confirm draft (local)")).text, /expired/i);
  await bot.say("5 pieces");
  for (const reply of [await bot.say("/draft"), await bot.tap(menu, "View draft")]) {
    assert.match(reply.text, /No draft yet/);
    assert.doesNotMatch(reply.text, /choco cookie/i);
  }
  await bot.say("Oreo cookie RM18 per bag of 3");
  assert.match((await bot.tap(prompt, "Clear draft")).text, /expired/i);
  assert.match((await bot.say("/draft")).text, /Oreo cookie — RM18.00/);
});

test("seller can clear a current draft using text alone and stale confirmations cannot clear edits", async () => {
  const bot = demo();
  await bot.say("Add Oreo cookie");
  assert.match((await bot.say("/clear")).text, /reset confirm/);
  await bot.say("RM18");
  assert.match((await bot.say("/reset confirm")).text, /fresh confirmation/);
  assert.match((await bot.say("/draft")).text, /Oreo/);
  await bot.say("clear session");
  assert.match((await bot.say("/reset confirm")).text, /No draft yet/);
  assert.match((await bot.say("/draft")).text, /No draft yet/);
  assert.match((await bot.say("/reset confirm")).text, /fresh confirmation/);
});
