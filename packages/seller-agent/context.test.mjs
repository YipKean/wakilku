import test from "node:test";
import assert from "node:assert/strict";
import { createConversation } from "./conversation.mjs";
import { sellerTurn } from "./turn.mjs";
import { createProvider } from "./openai.mjs";

const start = "Add Matcha cookie RM10 per box of 10, Oreo cookie RM15 per box of 8";
const prices = state => state.options.map(item => item.priceSen);
const update = edits => ({ intent: "update", edits, options: [], followUp: null });

test("opposite edit orders change the meaning of the same follow-up through recaps", async () => {
  const inputs = [];
  for (const last of [0, 1]) {
    const chat = createConversation();
    chat.turn(start);
    const edits = ["Matcha RM12", "yang kedua RM18"];
    chat.turn(edits[1 - last]);
    chat.turn(edits[last]);
    chat.turn("ringkasan");
    const provider = {
      check(input) { inputs.push(JSON.parse(input)); },
      extract() { assert.fail("A unique last edit resolves locally"); },
    };
    const result = await sellerTurn(chat, provider, { text: "Yang saya baru tukar tu, jadikan RM20", online: true });
    assert.deepEqual(prices(result), [1200, 1800].with(last, 2000));
    assert.deepEqual(inputs[last].lastEdit, [{ target: last, fields: ["priceSen"] }]);
    chat.replace(result.options.toReversed());
    assert.deepEqual(chat.context().lastEdit, []);
    chat.reset();
    assert.deepEqual(chat.context().lastEdit, []);
  }
  assert.deepEqual(inputs[0].options, inputs[1].options);
});

test("mixed Malay edits apply together and a last-edit ambiguity asks for a choice", () => {
  const chat = createConversation();
  const first = chat.turn(start);
  const batch = chat.turn("Matcha naik ke RM12, Oreo jadi RM18");
  assert.equal(batch.revision, first.revision + 1);
  assert.deepEqual(prices(batch), [1200, 1800]);
  assert.match(chat.turn("yang tadi RM21").reply, /Matcha.*Oreo/);
  assert.equal(chat.turn("Yes").revision, batch.revision);
  chat.turn("summary");
  assert.deepEqual(prices(chat.turn("第二个")), [1200, 2100]);
});

test("an ambiguous name holds the entire price batch until a displayed choice resolves it", () => {
  const chat = createConversation();
  chat.turn(start);
  const before = chat.turn("Add Matcha cake RM40 per box of 1");
  const choice = chat.turn("Matcha RM12, Oreo RM18");
  assert.equal(choice.revision, before.revision);
  assert.match(choice.reply, /1.*Matcha cookie.*3.*Matcha cake/);
  const edited = chat.turn("3");
  assert.deepEqual(prices(edited), [1000, 1800, 1200]);
  assert.equal(edited.revision, before.revision + 1);
});

test("model batches must cover the whole message and ground values on the right items", async () => {
  const chat = createConversation();
  const before = chat.turn(start);
  const edits = [
    { target: 0, reference: "Matcha", evidence: "Matcha letak RM12 dulu", changes: { priceSen: 1200 } },
    { target: 1, reference: "Oreo", evidence: "Oreo pula RM18 ya", changes: { priceSen: 1800 } },
  ];
  const text = edits.map(e => e.evidence).join(", ");
  let suggestion;
  const provider = { check() {}, extract() { return suggestion; } };
  const say = () => sellerTurn(chat, provider, { online: true, text });
  for (const invalid of [
    edits.slice(0, 1), edits.toReversed(),
    edits.with(1, { ...edits[1], target: 0 }),
    edits.with(1, { ...edits[1], changes: { priceSen: 1200 } }),
    edits.with(1, { ...edits[1], changes: { priceSen: 1800, quantity: 10 } }),
  ]) {
    suggestion = update(invalid);
    assert.equal((await say()).revision, before.revision);
  }
  suggestion = update(edits);
  const after = await say();
  assert.deepEqual(after.options, before.options.map((o, i) => ({ ...o, ...edits[i].changes })));
  assert.equal(after.revision, before.revision + 1);
});

test("a conflicting reference, question or hypothetical cannot write through the extractor", async () => {
  const chat = createConversation();
  const before = chat.turn("Matcha, Butter");
  for (const [text, reference] of [
    ["For the second item make it RM30", null],
    ["Make this one, the second item RM30", "this one"],
    ["Make this one, item  2 cost RM30", "this one"],
    ["Is Matcha RM30", "Matcha"],
    ["Kalau Matcha RM30", "Matcha"],
    ["Matcha RM30 ke.", "Matcha"],
    ["Matcha berat 250g, harga sama", "Matcha"],
  ]) {
    const provider = { check() {}, extract: () => update([{ target: 0, evidence: text, reference, changes: { priceSen: 3000 } }]) };
    const result = await sellerTurn(chat, provider, { online: true, text });
    assert.deepEqual(result.options, before.options, text);
    assert.equal(result.revision, before.revision);
  }
});

test("provider uses the strict multi-edit contract and keeps help separate", async () => {
  const provider = createProvider("fictional", async (_url, init) => {
    const { text, store, instructions } = JSON.parse(init.body);
    assert.equal(store, false);
    assert.equal(text.format.strict, true);
    assert.deepEqual(text.format.schema.properties.edits.items.required, ["target", "evidence", "reference", "changes"]);
    assert.match(instructions, /lastEdit/);
    return Response.json({ status: "completed", output: [{type:"message", content:[{type:"output_text", text:JSON.stringify(update([]))}]}] });
  });
  assert.deepEqual(await provider.extract("{}"), update([]));
});

test("a named correction checks the old price and harga sama changes only the weight", () => {
  const chat = createConversation();
  const before = chat.turn(start);
  assert.equal(chat.turn("Oreo bukan RM10, RM18").revision, before.revision);
  assert.deepEqual(prices(chat.turn("Oreo bukan RM15, RM18")), [1000, 1800]);
  const after = chat.turn("Oreo cookie tu 250g, harga sama");
  assert.deepEqual(after.options[1], { ...before.options[1], priceSen: 1800, weightGrams: 250 });
});
