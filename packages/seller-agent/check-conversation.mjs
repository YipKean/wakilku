import assert from "node:assert/strict";
import { createConversation } from "./conversation.mjs";
import { createProvider } from "./openai.mjs";
import { sellerTurn } from "./turn.mjs";

async function check(provider) {
  let chat = createConversation();
  const say = (text) => sellerTurn(chat, provider, { online: true, text });
  const macha = { name: "Macha cookie", priceSen: 1000, unit: "jug", weightGrams: 300, quantity: null };
  const batch = await say(
    "I sell two products. Macha cookie costs ten ringgit for a jug weighing 300 grams. Oreo cookie costs twelve ringgit per tin of eight pieces.",
  );
  assert.deepEqual(batch.options, [macha, { name: "Oreo cookie", priceSen: 1200, unit: "tin", quantity: 8 }]);
  assert.equal(batch.reviewed, false);
  console.log("PASS two products in one message");

  chat = createConversation();
  await say("Add Macha cookie");
  await say("RM10 for a jug, 300g");
  await say("around 5 pieces");
  const estimate = { ...macha, quantity: 5, approximate: true };
  assert.deepEqual(chat.view().options, [estimate]);
  await say("Add Oreo cookie");
  const two = await say("For this one it's ten ringgit for a tong weighing 450 grams.");
  const oreo = { name: "Oreo cookie", priceSen: 1000, unit: "tong", weightGrams: 450, quantity: null };
  assert.deepEqual(two.options, [estimate, oreo]);
  const mid = await say("summary");
  assert.equal(mid.revision, two.revision);
  assert.equal(mid.activeIndex, 1);
  await say("Add Cocoa cookie");
  await say("RM18");
  await say("a tin");
  const three = await say("12 pieces");
  const cocoa = { name: "Cocoa cookie", priceSen: 1800, unit: "tin", quantity: 12 };
  assert.deepEqual(three.options, [estimate, oreo, cocoa]);
  assert.equal(three.ready, true);
  assert.equal(three.reviewed, false);
  chat.review(three.revision);
  const edit = await say("Please change just Macha cookie to eleven ringgit. Leave the others alone.");
  assert.deepEqual(edit.options, [{ ...estimate, priceSen: 1100 }, oreo, cocoa]);
  assert.equal(edit.reviewed, false);
  const final = await say("recap");
  assert.equal(final.revision, edit.revision);
  assert.match(final.reply, /Macha cookie.*RM11.*300 g.*about 5 pieces/);
  assert.match(final.reply, /Oreo cookie.*tong.*450 g$/m);
  assert.match(final.reply, /Cocoa cookie.*tin of 12/);
  console.log("PASS three products, mid-chat recap, named correction and fresh review required");
}

if (import.meta.main) {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!process.argv.includes("--live") || !key) {
    console.error(
      "This paid test requires --live and OPENAI_API_KEY. It sends up to 16 requests with fictional listings.",
    );
    process.exitCode = 1;
  } else {
    let calls = 0;
    const provider = createProvider(key, async (url, init) => {
      if (calls >= 16) throw new Error("Request limit reached");
      console.log(++calls, new URL(url).pathname);
      return fetch(url, init);
    });
    await check(provider);
  }
}
