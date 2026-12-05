import test from "node:test";
import assert from "node:assert/strict";
import { createConversation } from "./conversation.mjs";
import { sellerTurn } from "./turn.mjs";

function seeded() {
  const chat = createConversation();
  chat.turn("Kaya roll RM11 per box of 6, Sesame bun RM15 per bag of 4");
  return chat;
}

test("a named price question survives a recap and accepts only the targeted answer", async () => {
  const chat = seeded();
  const before = chat.view();
  const first = chat.turn("tolong tukar harga Sesame");
  assert.equal(chat.context().pendingField, "priceSen");
  assert.equal(first.question, "Nak tukar harga Sesame bun jadi berapa?");
  assert.equal(chat.turn("Ya").questionId, first.questionId);
  const recap = chat.turn("请用中文总结一下");
  assert.equal(recap.questionId, first.questionId);
  assert.match(recap.question, /Sesame bun.*价格/);
  const second = chat.turn("change Kaya’s price");
  assert.notEqual(second.questionId, first.questionId);
  await assert.rejects(sellerTurn(chat, null, {
    text: "RM21", online: false, revision: first.revision, questionId: first.questionId,
  }), /question changed/);
  const result = chat.turn("dua belas ringgit lima puluh sen");
  assert.deepEqual(result.options, [{ ...before.options[0], priceSen: 1250 }, before.options[1]]);
  assert.equal(result.revision, before.revision + 1);
  assert.equal(result.reviewed, false);
  assert.equal(result.pendingEdit, false);
});

test("an unclear replacement price keeps its known subject and cancel erases the question", () => {
  const chat = seeded();
  const before = chat.view();
  const question = chat.turn("Sesame tukar harga, belum pasti");
  assert.match(question.question, /Sesame bun/);
  assert.deepEqual(question.options, before.options);
  assert.equal(chat.turn("batal").pendingEdit, false);
  assert.deepEqual(chat.turn("RM21").options, before.options);
});

test("bundle clarification keeps the old unit price until a name, amount and unit agree", () => {
  const chat = seeded();
  const before = chat.view();
  const bundle = chat.turn("Kaya RM24 untuk dua kotak");
  assert.match(bundle.reply, /Kaya roll.*set/);
  for (const text of ["Ya", "RM24", "Kaya RM24 per tin"]) {
    const after = chat.turn(text);
    assert.equal(after.questionId, bundle.questionId);
    assert.equal(after.revision, before.revision);
    assert.deepEqual(after.options, before.options);
    assert.equal(after.reviewed, false);
  }
  assert.throws(() => chat.review(before.revision), /review/);
  const after = chat.turn("Kaya dua belas ringgit sekotak");
  assert.deepEqual(after.options, [{ ...before.options[0], priceSen: 1200 }, before.options[1]]);
  assert.equal(after.pendingEdit, false);
  assert.equal(after.reviewed, false);
});

test("hypotheticals do not leave an affirmative price edit pending", () => {
  const chat = seeded();
  const first = chat.view();
  const question = chat.turn("Kalau Sesame dua puluh ringgit?");
  assert.match(question.reply, /Sesame bun.*RM15/);
  assert.equal(question.pendingEdit, false);
  assert.equal(chat.turn("Ya").revision, first.revision);
  assert.deepEqual(chat.view().options, first.options);
});

test("declining a price proposal clears it before an unrelated Yes", () => {
  for (const decline of ["tak nak", "jangan tukar", "No thanks", "不用了"]) {
    const chat = seeded();
    const before = chat.view();
    assert.equal(chat.turn("Sesame RM18 ke?").pendingEdit, true);
    assert.equal(chat.turn(decline).pendingEdit, false);
    assert.deepEqual(chat.turn("Ya").options, before.options);
  }
});

test("spoken question endings without punctuation never write or review a draft", () => {
  for (const text of ["Sesame RM22 kan", "Sesame RM22, right", "Sesame RM22，对吧", "Sesame RM22 對吧", "I wonder whether Sesame is RM22", "Sesame 多少钱", "Sesame 幾塊錢"]) {
    const chat = seeded();
    const before = chat.view();
    const result = chat.turn(text);
    assert.deepEqual(result.options, before.options, text);
    assert.equal(result.revision, before.revision);
    assert.equal(result.reviewed, false);
    assert.match(result.reply, /Sesame bun.*RM15/);
  }
});

test("a price correction in a follow-up cannot search other products by their old price", () => {
  const chat = seeded();
  const before = chat.view();
  const target = chat.turn("Sesame tukar harga");
  for (const text of ["bukan RM11, RM22", "RM22 bukan RM11", "not eleven ringgit, twenty two ringgit"]) {
    const result = chat.turn(text);
    assert.deepEqual(result.options, before.options, text);
    assert.equal(result.questionId, target.questionId);
  }
  const result = chat.turn("bukan RM15, RM22");
  assert.deepEqual(result.options, [before.options[0], { ...before.options[1], priceSen: 2200 }]);
});

test("online fallback preserves the pending question until a grounded suggestion resolves it", async () => {
  const chat = seeded();
  const question = chat.turn("Sesame tukar harga");
  const text = "Sesame letak RM21 dulu";
  let extracted = 0;
  const provider = { check() {}, extract() {
    extracted++;
    assert.equal(chat.view().questionId, question.questionId);
    return { intent: "update", options: [], followUp: null, edits: [{ target: 1, reference: "Sesame", evidence: text, changes: { priceSen: 2100 } }] };
  }};
  const result = await sellerTurn(chat, provider, { text, online: true, revision: question.revision, questionId: question.questionId });
  assert.equal(extracted, 1);
  assert.equal(result.pendingEdit, false);
  assert.deepEqual(result.options, [question.options[0], { ...question.options[1], priceSen: 2100 }]);
});

test("mixed-language batches preserve each item's amount and ask without misnaming a bundle", () => {
  for (const text of ["Kaya 改成二十令吉，Sesame 改成十二令吉", "Kaya RM20 和 Sesame 十二令吉"]) {
    const chat = seeded();
    const before = chat.view();
    assert.deepEqual(chat.turn(text).options, before.options.map((o, i) => ({ ...o, priceSen: i ? 1200 : 2000 })), text);
  }
  const chat = seeded();
  const before = chat.view();
  const held = chat.turn("Kaya RM20, Sesame RM18 for 2 packs");
  assert.deepEqual(held.options, before.options);
  assert.doesNotMatch(held.reply, /Kaya/);
});

test("recaps switch language without changing names, price, units or counts", () => {
  const chat = seeded();
  chat.turn("Please tukar Sesame to twenty ringgit");
  const malay = chat.turn("ringkasan");
  assert.match(malay.reply, /Sesame bun.*RM20\.00.*beg.*4 biji/);
  assert.match(malay.question, /Betul/);
  const chinese = chat.turn("recap in Chinese");
  assert.match(chinese.reply, /Kaya roll.*RM11\.00.*盒.*6个/);
  assert.match(chinese.question, /确认/);
  assert.equal(chinese.revision, malay.revision);
  assert.deepEqual(chinese.options, malay.options);
  const english = chat.turn("recap in English");
  assert.match(english.reply, /Sesame bun.*RM20\.00.*per bag of 4/);
});
