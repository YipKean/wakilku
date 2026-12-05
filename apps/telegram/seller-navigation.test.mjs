import assert from "node:assert/strict";
import test from "node:test";
import { createSellerBot } from "./seller-bot.mjs";

function demo() {
  const seller = { id: 45678, is_bot: false };
  const chat = { id: seller.id, type: "private" };
  let updateId = 0, messageId = 0;
  const sent = [];
  const bot = createSellerBot({
    sellerId: seller.id, token: "123456:" + "x".repeat(32),
    readCatalogue: () => Promise.resolve("Published listings"),
    fetchImpl: async (url, { body }) => {
      const payload = JSON.parse(body);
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
