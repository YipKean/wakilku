import test from "node:test";
import assert from "node:assert/strict";
import { readPrices, hasBundlePrice } from "./money.mjs";
import { createConversation } from "./conversation.mjs";
import { sellerTurn } from "./turn.mjs";

test("money mentions retain their exact source spans and use integer sen", () => {
  for (const [phrase, sen] of [
    ["RM20", 2000], ["RM 20.05", 2005], ["20.5 ringgit", 2050],
    ["dua puluh ringgit lima puluh sen", 2050], ["dua belas ringgit", 1200],
    ["lapan puluh sembilan ringgit dan sebelas sen", 8911],
    ["twenty-five ringgit and five cents", 2505], ["50 sen", 50],
    ["二十令吉", 2000], ["二十五令吉五十仙", 2550], ["十二块钱", 1200],
  ]) {
    const text = "🍪 Oreo jadi " + phrase + "!";
    const [p, ...extra] = readPrices(text);
    assert.deepEqual(extra, []);
    assert.equal(p?.sen, sen, text);
    assert.equal(text.slice(p.start, p.end), phrase);
  }
  assert.deepEqual(readPrices("RM10, Oreo jadi RM12.40").map(p => p.sen), [1000, 1240]);
});

test("unverified and malformed money does not yield a plausible partial value", () => {
  for (const text of [
    "RM20.005", "RM1,000", "RM-20", "-RM20", "RM1e3", "RM999999999",
    "one hundred and twenty ringgit", "satu ratus lima ringgit", "一百二十令吉",
    "RM20.50 and 40 sen", "20 ringgit 150 sen", "five five ringgit", "dua ringgit setengah",
    "one point five ringgit", "二点五令吉", "Oreo 250g", "box of 8", "RM20 and half", "RM15 to 20", "10 to 20 ringgit", "20 or 30 ringgit", "RM20. 50", "二十块五一盒",
  ]) assert.deepEqual(readPrices(text), [], text);
});

test("bundle indicators distinguish the offer from what is inside one selling unit", () => {
  for (const text of ["Oreo RM20 untuk dua kotak", "Oreo RM20 total for two boxes", "两盒二十令吉",
    "2 for RM20", "Oreo RM20 for both", "Oreo RM20 for three pieces", "RM20 2-pack", "2 for twenty five ringgit", "一共两盒", "RM20 / pair"])
    assert.ok(hasBundlePrice(text), text);
  for (const text of ["Oreo RM20 per box of 8", "RM20 for one box", "RM20 untuk satu kotak",
    "一盒二十令吉", "RM20, 250g", "RM10 untuk 0 ketul"])
    assert.equal(hasBundlePrice(text), false, text);
});

async function interpreted(chat, text, result) {
  // Exercise the validator independently of which phrases today's local parser recognises.
  const localFallback = { ...chat, local: () => null };
  return sellerTurn(localFallback, { check() {}, extract() { return result; } }, { text, online: true });
}

test("model price changes reject totals, unrelated amounts and mismatched selling units", async () => {
  const chat = createConversation();
  const original = chat.turn("Add Oreo cookie RM15 per box of 8");
  for (const text of ["Oreo total RM20 for two boxes", "Oreo kos penghantaran RM20", "Oreo RM20 per bag",
    "Oreo 两个盒子卖二十令吉", "Oreo RM20 a piece", "Oreo RM20 sebiji", "Oreo 改成每片二十令吉",
    "Oreo price was RM20 last week", "Oreo harga minggu lepas RM20", "Oreo costs me RM20 to make"]) {
    const edit = { target: 0, reference: "Oreo", evidence: text, changes: { priceSen: 2000 } };
    const state = await interpreted(chat, text, { intent: "update", edits: [edit], options: [], followUp: null });
    assert.deepEqual(state.options, original.options, text);
    assert.equal(state.revision, original.revision);
    assert.equal(state.reviewed, false);
  }
});

test("a proposed addition cannot import a wrong price or switch prices across named items", async () => {
  const option = (name, priceSen) => ({ name, priceSen, unit: "box", quantity: 8 });
  for (const [text, options, accepted] of [
    ["Offer Oreo RM20 for two boxes", [option("Oreo", 2000)], false],
    ["Offer Oreo RM20 per box", [option("Oreo", 1500)], false],
    ["Offer Oreo RM20 per bag", [option("Oreo", 2000)], false],
    ["Offer Oreo RM20, Matcha RM15", [option("Oreo", 1500), option("Matcha", 2000)], false],
    ["Offer Oreo RM20, Matcha RM15", [option("Oreo", 2000), option("Matcha", 1500)], true],
  ]) {
    const chat = createConversation();
    const original = chat.view();
    const result = await interpreted(chat, text, { intent: "add", edits: [], options, followUp: null });
    assert.deepEqual(result.options, accepted ? options : original.options);
    assert.equal(result.revision, original.revision + Number(accepted));
  }
});

test("a late extraction or help fallback cannot answer a newer question on the same revision", async () => {
  for (const fail of [false, true]) {
    const chat = createConversation();
    chat.turn("Add Oreo cookie RM15 per box of 8");
    const before = chat.view();
    const started = Promise.withResolvers(), answer = Promise.withResolvers();
    const text = fail ? "dont understand" : "Set Oreo to twenty ringgit please";
    const pending = sellerTurn({ ...chat, local: () => null }, {
      check() {}, extract() { started.resolve(); return answer.promise; },
    }, { text, online: true });
    await started.promise;
    const newer = chat.priceQuestion(0, 2100);
    assert.equal(before.revision, newer.revision);
    assert.notEqual(before.questionId, newer.questionId);
    if (fail) answer.reject(new Error("test provider unavailable"));
    else answer.resolve({ intent: "update", edits: [{ target: 0, reference: "Oreo", evidence: text, changes: { priceSen: 2000 } }], options: [], followUp: null });
    await assert.rejects(pending, error => error.status === 409);
    assert.deepEqual(chat.view(), newer);
  }
});

test("only an affirmative price declaration can change the current selling price", async () => {
  const unchanged = ["Oreo: RM20, buy one get one free", "Oreo RM20 for 2 pax", "Oreo RM20 for 4 cookies", "Oreo RM20-ish",
    "Oreo RM20 kan", "Oreo RM20 right", "Oreo 二十令吉对吧", "I wonder whether Oreo sells for RM20", "I paid RM20 for Oreo"];
  const updates = ["The selling price I want for Oreo is twenty ringgit.", "Untuk Oreo, harga yang saya nak sekarang dua puluh ringgit.",
    "Oreo的售价是二十令吉", "Make Oreo twenty ringgit.", "Oreo pula RM20 ya"];
  for (const [expected, cases] of [[1500, unchanged], [2000, updates]]) {
    for (const text of cases) {
      const chat = createConversation();
      const before = chat.turn("Add Oreo cookie RM15 per box of 8");
      const edits = [{ target: 0, reference: "Oreo", evidence: text, changes: { priceSen: 2000 } }];
      const provider = { check() {}, extract() { return { intent: "update", edits, options: [], followUp: null }; } };
      const state = await sellerTurn(chat, provider, { text, online: true });
      assert.deepEqual(state.options, [{ ...before.options[0], priceSen: expected }], text);
      assert.equal(state.revision, before.revision + Number(expected === 2000), text);
      assert.equal(state.reviewed, false);
    }
  }
});

test("model answers to a pending price question cannot change another item or an unrelated field", async () => {
  const chat = createConversation();
  chat.turn("Add Matcha cookie RM10 per box of 10, Oreo cookie RM15 per box of 8");
  const before = chat.turn("Oreo tukar harga");
  for (const [text, target, reference, changes] of [
    ["Matcha is RM20 please", 0, "Matcha", { priceSen: 2000 }],
    ["Oreo is RM20 per bag", 1, "Oreo", { priceSen: 2000, unit: "bag" }],
  ]) {
    const edits = [{ target, reference, evidence: text, changes }];
    const after = await interpreted(chat, text, { intent: "update", edits, options: [], followUp: null });
    assert.deepEqual(after.options, before.options);
    assert.equal(after.questionId, before.questionId);
  }
  const text = "Let's say twenty ringgit";
  const edits = [{ target: 1, reference: null, evidence: text, changes: { priceSen: 2000 } }];
  const after = await interpreted(chat, text, { intent: "update", edits, options: [], followUp: null });
  assert.deepEqual(after.options, before.options.with(1, { ...before.options[1], priceSen: 2000 }));
  assert.equal(after.pendingEdit, false);
});

test("an unverified declaration asks for the named item's price without suggesting an amount", async () => {
  const chat = createConversation();
  const before = chat.turn("Add Matcha cookie RM10 per box of 10, Oreo cookie RM15 per box of 8");
  const text = "I paid RM20 for Oreo";
  const edits = [{ target: 1, reference: "Oreo", evidence: text, changes: { priceSen: 2000 } }];
  const after = await interpreted(chat, text, { intent: "update", edits, options: [], followUp: null });
  assert.deepEqual(after.options, before.options);
  assert.match(after.question, /Oreo/i);
  assert.doesNotMatch(after.question, /RM20/);
  assert.equal(chat.context().pendingField, "priceSen");
  assert.equal(chat.context().activeIndex, 1);
});

test("a suggestion cannot reprice a box as a piece by changing the unit at the same time", async () => {
  const chat = createConversation();
  const before = chat.turn("Add Oreo cookie RM15 per box of 8");
  const text = "Oreo RM20 per piece";
  const edits = [{ target: 0, reference: "Oreo", evidence: text, changes: { priceSen: 2000, unit: "piece" } }];
  const state = await interpreted(chat, text, { intent: "update", edits, options: [], followUp: null });
  assert.deepEqual(state.options, before.options);
  assert.equal(state.revision, before.revision);
});
