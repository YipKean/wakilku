import test from "node:test";
import assert from "node:assert/strict";
import { createConversation, formatOption, isHelp } from "./conversation.mjs";

test("a seller can finish pricing before answering the packaging question", () => {
  const chat = createConversation();
  chat.turn("Matcha cookie, oreo cookie, banana cake");
  const first = chat.turn("RM10");
  assert.equal(chat.turn("RM15").revision, first.revision);
  const priced = chat.turn("RM15, and RM 20 for banana. cake");
  assert.deepEqual(priced.options.map((o) => o.priceSen), [1000, 1500, 2000]);
  assert.match(priced.reply, /RM15.00 for oreo cookie and RM20.00 for banana cake/);
  assert.equal(priced.activeIndex, 0);
});

test("Malay portions stay unresolved until the seller states what the price includes", () => {
  const chat = createConversation();
  let result = chat.turn("ayam potong empat RM10 satu ekor RM28");
  assert.equal(result.options.length, 2);
  assert.deepEqual(
    result.options.map(({ priceSen, unit, quantity }) => ({ priceSen, unit, quantity })),
    [
      { priceSen: 1000, unit: null, quantity: null },
      { priceSen: 2800, unit: "ekor", quantity: 1 },
    ],
  );
  assert.match(result.reply, /RM10.*berapa/i);
  assert.equal(result.ready, false);
  result = chat.turn("RM10 untuk 1 ketul");
  assert.deepEqual(result.options[0], {
    name: "ayam potong empat",
    priceSen: 1000,
    unit: "ketul",
    quantity: 1,
  });
  const reviewed = chat.review(result.revision);
  assert.equal(reviewed.reviewed, true);
  assert.equal(reviewed.ready, true);
  assert.throws(() => chat.review(result.revision), /reviewed/);
});

test("English box quantity and decimal price parse without network access", () => {
  const result = createConversation().turn("Matcha cookies RM28 per box of 10");
  assert.deepEqual(result.options, [{ name: "Matcha cookies", priceSen: 2800, unit: "box", quantity: 10 }]);
  assert.equal(result.ready, true);
});

test("corrects a uniquely identified price and invalidates prior review", () => {
  const chat = createConversation();
  const first = chat.turn("Matcha cookies RM28 per box of 10 and RM40 per box of 20");
  const reviewed = chat.review(first.revision);
  const changed = chat.turn("bukan RM28, RM18");
  assert.equal(changed.options[0].priceSen, 1800);
  assert.equal(changed.options[1].priceSen, 4000);
  assert.equal(changed.reviewed, false);
  assert.ok(changed.revision > reviewed.revision);
  const reversed = chat.turn("RM16 bukan RM18");
  assert.equal(reversed.options[0].priceSen, 1600);
  const snapshot = chat.view();
  const noisy = chat.turn("bukan RM16, RM15, extra RM12");
  assert.deepEqual(noisy.options, snapshot.options);
  assert.equal(noisy.revision, snapshot.revision);
});

test("ambiguous edits do not mutate options and review rejects stale or incomplete state", () => {
  const chat = createConversation();
  const initial = chat.turn("ayam potong empat RM10 satu ekor RM28");
  const before = chat.view();
  const ambiguous = chat.turn("bukan RM99, RM18");
  assert.deepEqual(ambiguous.options, before.options);
  assert.equal(ambiguous.revision, before.revision);
  assert.throws(() => chat.review(initial.revision), /reviewed/);
  assert.throws(() => chat.replace([{ name: "bad", priceSen: -1, unit: "box", quantity: 1 }]), /Invalid/);
  assert.deepEqual(chat.view().options, before.options);
});

test("replace is full, rejects unknown keys, and reset keeps revision monotonic", () => {
  const chat = createConversation();
  assert.throws(
    () => chat.replace([{ name: "Cookies\nConfirmed", priceSen: 2800, unit: "box", quantity: 10 }]),
    /Invalid/,
  );
  const first = chat.replace([{ name: "Cookies", priceSen: null, unit: null, quantity: null }]);
  assert.equal(first.ready, false);
  assert.throws(
    () => chat.replace([{ name: "x", priceSen: 100, unit: "box", quantity: 1, approved: true }]),
    /Invalid/,
  );
  const reset = chat.reset();
  assert.equal(reset.revision, first.revision + 1);
  assert.deepEqual(reset.options, []);
  assert.equal(reset.reviewed, false);
});

test("unresolved portions require a matching price and a valid count", () => {
  const chat = createConversation();
  const first = chat.turn("Ayam potong empat RM10, satu ekor RM28");
  assert.equal(first.options[1].name, "satu ekor");
  assert.deepEqual(chat.turn("RM28 untuk 1 ketul").options, first.options);
  assert.throws(() => chat.turn("RM10 untuk 0 ketul"));
  assert.deepEqual(chat.turn("RM28 bukan RM18").options, first.options);
  assert.equal(chat.turn("satu ketul").ready, true);
  assert.equal(createConversation().turn("Cookies RM12.50 per box").options[0].quantity, null);
  assert.equal(createConversation().turn("Cookies RM12.501").options.length, 0);
  for (const text of [
    "Cookies -RM10 pack 2",
    "Cookies aren't RM10 pack 2",
    "Biskut tidak berharga RM10 pek 2",
  ]) {
    assert.deepEqual(createConversation().turn(text).options, []);
  }
});

test("local seller turns retain product context through summaries and short price repeats", () => {
  const chat = createConversation();
  assert.ok(chat.local("Add a macha cookie"));
  assert.ok(chat.local("RM10 for a jug, 300g"));
  assert.ok(chat.local("around 5 pieces"));
  const beforeSummary = chat.view();
  assert.match(chat.local("What is it again summary for me").reply, /macha cookie.*RM10/);
  assert.equal(chat.view().revision, beforeSummary.revision);
  chat.local("Add Oreo cookie.");
  chat.local("RM10 per jug, 300g");
  const afterFacts = chat.view();
  assert.equal(chat.local("RM10").revision, afterFacts.revision);
  assert.equal(chat.local("Ten ringgit").revision, afterFacts.revision);
  const options = chat.view().options;
  assert.deepEqual(
    options.map(({ name, priceSen, unit, weightGrams, quantity, approximate }) => ({
      name,
      priceSen,
      unit,
      weightGrams,
      quantity,
      approximate,
    })),
    [
      { name: "macha cookie", priceSen: 1000, unit: "jug", weightGrams: 300, quantity: 5, approximate: true },
      {
        name: "Oreo cookie",
        priceSen: 1000,
        unit: "jug",
        weightGrams: 300,
        quantity: null,
        approximate: undefined,
      },
    ],
  );
  assert.match(formatOption(options[0], 0), /^1\. macha cookie — RM10\.00/);
  assert.equal(chat.local("Add 2 boxes please"), null);
  const beforeClarify = chat.view();
  chat.clarify();
  assert.equal(chat.view().revision, beforeClarify.revision);
  assert.equal(chat.view().activeIndex, beforeClarify.activeIndex);
});

test("when two items need prices the next answer goes to the item in the question", () => {
  const chat = createConversation();
  chat.turn("Add matcha cookie");
  chat.turn("Add Oreo cookie");
  const recap = chat.turn("summary");
  assert.match(recap.reply, /price unknown/);
  assert.match(recap.question, /Oreo cookie/);
  assert.equal(recap.activeIndex, 1);
  const next = chat.turn("RM10 per jug, 300g");
  assert.match(next.question, /matcha cookie/);
  assert.equal(next.activeIndex, 0);
  chat.turn("RM12 per jug, 300g");
  chat.turn("about 5 pieces");
  const exact = chat.turn("6 pieces");
  assert.equal(exact.options[0].quantity, 6);
  assert.equal(exact.options[0].approximate, undefined);
  assert.equal(exact.options[1].quantity, null);
  assert.deepEqual(chat.turn("10 sen").options, exact.options);
});

test("one request can add two separately priced products", () => {
  const chat = createConversation();
  const result = chat.turn("Add Macha cookie RM10 per jug, 300g and Oreo cookie RM12 per tin of 8");
  assert.deepEqual(
    result.options.map(({ name, priceSen, unit, weightGrams, quantity }) => ({
      name,
      priceSen,
      unit,
      weightGrams,
      quantity,
    })),
    [
      { name: "Macha cookie", priceSen: 1000, unit: "jug", weightGrams: 300, quantity: null },
      { name: "Oreo cookie", priceSen: 1200, unit: "tin", weightGrams: undefined, quantity: 8 },
    ],
  );
  const summary = chat.local("summary");
  assert.match(summary.reply, /Macha cookie.*RM10.*jug.*300 g/);
  assert.match(summary.reply, /Oreo cookie.*RM12.*tin.*8/);
});

test("a longer multi-product chat keeps facts scoped and rejects ambiguous price changes", () => {
  const chat = createConversation();
  chat.turn("Add Macha cookie");
  chat.turn("RM10 for a jug, 300g");
  chat.turn("around 5 pieces");
  chat.turn("Add Oreo cookie");
  chat.turn("RM10 per tong, 450g");
  assert.match(chat.turn("summary").reply, /Macha cookie.*about 5 pieces/);
  chat.turn("Add Cocoa cookie");
  chat.turn("RM18");
  chat.turn("a tin");
  chat.turn("12 pieces");
  assert.match(chat.turn("recap").reply, /Cocoa cookie.*RM18/);
  assert.deepEqual(chat.view().options, [
    { name: "Macha cookie", priceSen: 1000, unit: "jug", weightGrams: 300, quantity: 5, approximate: true },
    { name: "Oreo cookie", priceSen: 1000, unit: "tong", weightGrams: 450, quantity: null },
    { name: "Cocoa cookie", priceSen: 1800, unit: "tin", quantity: 12 },
  ]);
  const reviewed = chat.review(chat.view().revision);
  const beforeAmbiguous = chat.view();
  const ambiguous = chat.turn("bukan RM10, RM20");
  assert.deepEqual(ambiguous.options, beforeAmbiguous.options);
  assert.equal(ambiguous.revision, beforeAmbiguous.revision);
  const changed = chat.turn("Update Macha cookie to RM11");
  assert.equal(changed.options[0].priceSen, 1100);
  assert.equal(changed.options[0].quantity, 5);
  assert.equal(changed.options[0].approximate, true);
  assert.equal(changed.options[1].priceSen, 1000);
  assert.equal(changed.reviewed, false);
  assert.ok(changed.revision > reviewed.revision);
});

test("a batch has no implicit edit target and a choice of containers stays unresolved", () => {
  const chat = createConversation();
  const batch = chat.turn("Add Macha cookie RM10 per jug, 300g and Oreo cookie RM12 per tin of 8");
  assert.equal(batch.activeIndex, null);
  assert.equal(chat.turn("RM15").revision, batch.revision);
  assert.equal(chat.turn("Update Oreo cookie to RM15").options[1].priceSen, 1500);
  chat.turn("Add Cocoa cookie");
  const priced = chat.turn("RM18");
  const choice = chat.turn("a jug or a tong or a tin");
  assert.equal(choice.revision, priced.revision);
  assert.match(choice.reply, /Which selling unit/);
  assert.equal(choice.options[2].unit, null);
  assert.equal(chat.turn("a tong").options[2].unit, "tong");
});

test("clarification progresses without changing facts, review, or focus", () => {
  const chat = createConversation();
  chat.turn("Add Macha cookie RM10 per jug, 300g");
  chat.turn("Add Oreo cookie RM20 per tin of 8");
  chat.turn("Add 牙菇餅 RM30");
  const asked = chat.turn("500 g");
  assert.match(asked.question, /RM30\.00 for 500 g of 牙菇餅/);
  const before = chat.view();
  assert.equal(isHelp("1"), false);
  assert.equal(isHelp("one"), false);
  assert.match(chat.turn("1").reply, /say one.*500 g pack.*tin/i);
  assert.match(chat.turn("dont understand").reply, /customer takes home.*bag.*by weight/i);
  assert.match(chat.clarify("dont understand").reply, /buying 牙菇餅.*by weight/i);
  const after = chat.view();
  assert.deepEqual(after.options, before.options);
  assert.equal(after.revision, before.revision);
  assert.equal(after.activeIndex, before.activeIndex);
  assert.equal(after.question, after.reply);
  assert.notEqual(after.question, before.question);
  assert.equal(after.reviewed, before.reviewed);
  const resolved = chat.turn("1 tin");
  assert.equal(resolved.options[2].unit, "tin");
  assert.equal(resolved.options[2].quantity, null);
  assert.equal(resolved.options[0].name, "Macha cookie");
  assert.equal(resolved.options[1].name, "Oreo cookie");
});

test("seller language controls help and explicit containers do not invent piece counts", () => {
  const chinese = createConversation();
  chinese.turn("Add 牙菇餅 RM30");
  chinese.turn("500 g");
  assert.match(chinese.turn("不明白").reply, /一罐.*一袋.*按重量/);
  const tin = chinese.turn("一罐");
  assert.equal(tin.options[0].unit, "罐");
  assert.equal(tin.options[0].quantity, null);

  const malay = createConversation();
  malay.turn("Add biskut RM30");
  malay.turn("500 g");
  assert.match(malay.turn("tak faham").reply, /satu pek.*ikut berat/);
  const pack = malay.turn("satu pek");
  assert.equal(pack.options[0].unit, "pek");
  assert.equal(pack.options[0].quantity, null);

  const weighted = createConversation();
  weighted.turn("Add cookies RM30");
  weighted.turn("500 g");
  assert.equal(weighted.turn("by weight").options[0].unit, "portion");
  assert.equal(weighted.view().options[0].quantity, null);
});

test("weight-based prices need grams, not invented packaging or counts", () => {
  const chat = createConversation();
  chat.turn("Add 牙菇餅 RM30");
  const empty = chat.turn("by weight");
  assert.equal(empty.ready, false);
  const help = chat.turn("dont understand");
  assert.notEqual(help.reply, empty.question);
  assert.equal(help.revision, empty.revision);
  const sold = chat.turn("500 g");
  assert.equal(sold.ready, true);
  assert.match(sold.reply, /RM30\.00 · per 500 g/);
  const direct = createConversation().turn("Add 牙菇餅 RM30 per 500 g");
  assert.deepEqual(direct.options, sold.options);
  assert.equal(chat.turn("help").reviewed, false);
});

test("a larger container count or a different question doesn't turn into one tin", () => {
  const chat = createConversation();
  const price = chat.turn("Add Cookies");
  const explained = chat.turn("dont understand");
  assert.match(explained.reply, /charge/);
  assert.equal(explained.revision, price.revision);
  chat.turn("RM30");
  const weighted = chat.turn("500g");
  for (const reply of ["2 tin", "两罐", "1", "one", "yes"])
    assert.deepEqual(chat.turn(reply).options, weighted.options);
  assert.equal(chat.turn("one pack").options[0].quantity, null);
});

test("explicit rename changes a single chat draft, keeps its terms and requires fresh review", () => {
  const chat = createConversation();
  chat.turn("Matcha RM10 per box of 5");
  chat.review(chat.view().revision);
  const terms = chat.view().options[0];
  const renamed = chat.turn("Rename to Matcha Cookies");
  assert.deepEqual(renamed.options, [{ ...terms, name: "Matcha Cookies" }]);
  assert.equal(renamed.reviewed, false);
  assert.equal(renamed.ready, true);
  chat.turn("Add Oreo cookie");
  const multiple = chat.view();
  assert.deepEqual(chat.turn("Rename to Cocoa").options, multiple.options);
});
