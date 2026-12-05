import assert from "node:assert/strict";
import { createConversation } from "./conversation.mjs";
import { sellerTurn } from "./turn.mjs";

const seed = "Matcha cookie RM10 per box of 10, Oreo cookie RM15 per box of 8";
const baseOptions = [
  { name: "Matcha cookie", priceSen: 1000, unit: "box", quantity: 10 },
  { name: "Oreo cookie", priceSen: 1500, unit: "box", quantity: 8 },
];
const results = [];
let extractorCalls = 0;

function record(id, mode, expected, actual, ok, input = expected) {
  results.push({ id, mode, input, expected, actual, ok });
}

function makeChat() {
  const chat = createConversation();
  chat.turn(seed);
  return chat;
}

function scriptedProvider(response) {
  return { check() {}, extract() { extractorCalls++; return response; } };
}

function suggestion(text, target = 1, priceSen = 2000, reference = "Oreo") {
  return {
    intent: "update",
    edits: [{ target, reference, evidence: text, changes: { priceSen } }],
    options: [],
    followUp: null,
  };
}

async function online(chat, text, output) {
  return sellerTurn(chat, scriptedProvider(output), { text, online: true });
}

function check(id, mode, expected, actual, predicate, input = expected) {
  record(id, mode, expected, JSON.stringify(actual), predicate(actual), input);
}

async function priceForm(text, amount, providerMode) {
  const chat = makeChat();
  const before = chat.view();
  const callsBefore = extractorCalls;
  const state = providerMode
    ? await online(chat, text, suggestion(text, 1, amount, text.includes("Oreo") ? "Oreo" : "Oreo"))
    : chat.turn(text);
  const unchanged = state.options[0].name === baseOptions[0].name &&
    state.options[0].unit === baseOptions[0].unit && state.options[0].quantity === baseOptions[0].quantity &&
    state.options[1].name === baseOptions[1].name && state.options[1].unit === baseOptions[1].unit &&
    state.options[1].quantity === baseOptions[1].quantity;
  return { chat, before, state, unchanged, didExtract: extractorCalls > callsBefore };
}

async function main() {
  for (const text of ["Oreo jadi RM20", "Oreo jadi dua puluh ringgit", "Please tukar Oreo to twenty ringgit", "Oreo 改成二十令吉"]) {
    const amount = 2000;
    const actual = await priceForm(text, amount, false);
    check("S1", "offline/local", `Oreo price ${amount}; all other fields unchanged`, actual.state,
      s => s.options[1]?.priceSen === amount && actual.unchanged && s.options[0].priceSen === 1000, text);
    const scripted = await priceForm(text, amount, true);
    check("S1", `online mode/${scripted.didExtract ? "scripted extractor" : "local short-circuit"}`, `Oreo price ${amount}; all other fields unchanged`, scripted.state,
      s => s.options[1]?.priceSen === amount && scripted.unchanged && s.options[0].priceSen === 1000, text);
  }

  for (const [text, amount] of [["Oreo jadi dua puluh ringgit lima puluh sen", 2050], ["Oreo jadi RM20.50", 2050]]) {
    const actual = await priceForm(text, amount, false);
    check("S2", "offline/local", `Oreo price ${amount}; pack unchanged`, actual.state,
      s => s.options[1]?.priceSen === amount && actual.unchanged, text);
    const scripted = await priceForm(text, amount, true);
    check("S2", `online mode/${scripted.didExtract ? "scripted extractor" : "local short-circuit"}`, `Oreo price ${amount}; pack unchanged`, scripted.state,
      s => s.options[1]?.priceSen === amount && scripted.unchanged, text);
  }

  for (const text of ["Oreo RM18 ke?", "Kalau Oreo RM18?"]) {
    const chat = makeChat(); const before = chat.view();
    const state = chat.turn(text);
    check("S3", "offline/local", "answer the Oreo price question in context without editing/reviewing", state,
      s => s.revision === before.revision && JSON.stringify(s.options) === JSON.stringify(before.options) && !s.reviewed && /Oreo/i.test(s.reply) && /15|18|price|harga/i.test(s.reply), text);
  }
  {
    const chat = makeChat(); chat.turn("Oreo RM18 ke?"); const before = chat.view();
    const state = chat.turn("tak");
    check("S3", "offline/local decline", "decline leaves draft untouched", state,
      s => s.revision === before.revision && JSON.stringify(s.options) === JSON.stringify(before.options) && !s.reviewed, "Oreo RM18 ke? → tak");
  }

  {
    const chat = makeChat(); const start = chat.view();
    const asked = chat.turn("Oreo tukar harga"); const question = asked.question;
    const recap = chat.turn("ringkasan");
    const answered = chat.turn("RM22");
    check("S4", "offline/local", "ask only Oreo price; recap preserves question; answer updates Oreo only", answered,
      s => /Oreo/i.test(question) && /Oreo/i.test(recap.question) && s.options[1]?.priceSen === 2200 &&
        s.options[0]?.priceSen === 1000 && s.options[1]?.quantity === 8 && s.options[1]?.unit === "box" &&
        s.revision === start.revision + 1, "Oreo tukar harga → ringkasan → RM22");
  }

  for (const sequence of [["Matcha RM12", "Oreo RM18"], ["Oreo RM18", "Matcha RM12"]]) {
    const chat = makeChat(); sequence.forEach(text => chat.turn(text)); chat.turn("summary");
    const lastIndex = sequence.at(-1).startsWith("Oreo") ? 1 : 0;
    const result = chat.turn("yang tadi RM21");
    check("S5", "offline/local", `only last-edited item ${lastIndex} changes to RM21`, result,
      s => s.options[lastIndex]?.priceSen === 2100 && s.options[1-lastIndex]?.priceSen === (lastIndex ? 1200 : 1800), `${sequence.join("; ")} then recap then yang tadi RM21`);
  }

  {
    const chat = makeChat(); chat.turn("Add Matcha cake RM40 per box of 1"); const before = chat.view();
    const choice = chat.turn("Matcha RM12, Oreo RM18");
    const noPartial = choice.revision === before.revision && JSON.stringify(choice.options) === JSON.stringify(before.options);
    const selected = chat.turn("Matcha cake");
    check("S6", "offline/local", "no partial edit pending choice; selection applies intended batch and preserves Matcha cookie", selected,
      s => noPartial && s.options[0].priceSen === 1000 && s.options[1].priceSen === 1800 && s.options[2].priceSen === 1200, "Add Matcha cake RM40 per box of 1; Matcha RM12, Oreo RM18; Matcha cake");
  }

  {
    const chat = makeChat(); const before = chat.view(); const result = chat.turn("Oreo cookie tu 250g, harga sama");
    check("S7", "offline/local weight", "only weight changes", result,
      s => s.options[1].weightGrams === 250 && s.options[1].priceSen === 1500 && s.options[1].unit === "box" && s.options[1].quantity === 8 && JSON.stringify(s.options[0]) === JSON.stringify(before.options[0]), "Oreo cookie tu 250g, harga sama");
  }
  {
    const chat = createConversation(); chat.turn("Add Matcha cookie"); chat.turn("RM10"); const before = chat.view();
    const one = chat.turn("1");
    check("S7", "offline/local incomplete item", "explain missing selling unit without inferred count", one,
      s => s.revision === before.revision && s.options[0].quantity === null && s.options[0].unit === null && !s.reviewed && !/\b10 pieces\b/i.test(s.reply), "Add Matcha cookie → RM10 → 1");
  }

  {
    const chat = makeChat(); chat.turn("Oreo jadi RM20"); const mixed = chat.turn("Please tukar Oreo jadi RM20"); const result = chat.turn("ringkasan");
    check("S8", "offline/local Malay recap", "Malay preference carries across courtesy word; localized price/unit/count", result,
      s => s.options[1].priceSen === 2000 && s.options[1].unit === "box" && s.options[1].quantity === 8 && /Oreo/.test(s.reply) && /RM20/.test(s.reply) && /kotak|sekotak|pek/i.test(s.reply) && /harga|draf|semua|balas/i.test(s.reply) && !s.reviewed && mixed.revision === 2, "Malay start; Oreo jadi RM20; Please tukar Oreo jadi RM20; ringkasan");
  }
  {
    const chat = makeChat(); chat.turn("Oreo RM20"); const result = chat.turn("请用中文总结");
    check("S8", "offline/local Chinese recap request", "recap in requested language with exact price, unit and count", result,
      s => s.options[1].priceSen === 2000 && s.options[1].unit === "box" && s.options[1].quantity === 8 && /Oreo/.test(s.reply) && /20/.test(s.reply) && /盒|箱|包/.test(s.reply) && !s.reviewed, "Oreo RM20; 请用中文总结");
  }

  {
    const text = "I want the Oreo at twenty ringgit please.";
    const chat = makeChat(); const before = chat.view();
    const callsBefore = extractorCalls;
    const wrong = suggestion(text, 1, 9900, "Oreo");
    const result = await online(chat, text, wrong);
    check("S9", "online/scripted wrong amount", "reject wrong amount; preserve all fields and revision", result,
      s => s.revision === before.revision && JSON.stringify(s.options) === JSON.stringify(before.options) && !s.reviewed && extractorCalls === callsBefore + 1, text);
    const wrongItemText = "Oreo is RM20 please";
    const wrongItemChat = makeChat(); const wrongItemBefore = wrongItemChat.view();
    const wrongItem = await online(wrongItemChat, wrongItemText, suggestion(wrongItemText, 0, 2000, "Matcha"));
    check("S9", "online/scripted wrong product", "reject wrong product; preserve all fields and revision", wrongItem,
      s => s.revision === wrongItemBefore.revision && JSON.stringify(s.options) === JSON.stringify(wrongItemBefore.options) && !s.reviewed, wrongItemText);
  }

  {
    const text = "Oreo is RM20 total for two boxes";
    const chat = makeChat(); const before = chat.view();
    const proposed = suggestion(text, 1, 2000, "Oreo");
    const result = await online(chat, text, proposed);
    check("S11", "online/scripted wrong total interpreted as unit price", "reject total for two boxes; keep complete draft unchanged", result,
      s => s.revision === before.revision && JSON.stringify(s.options) === JSON.stringify(before.options) && !s.reviewed, text);
  }

  for (const item of results) {
    console.log(`${item.ok ? "PASS" : "FAIL"} ${item.id} [${item.mode}] input=${JSON.stringify(item.input)} expected=${item.expected} actual=${item.actual}`);
  }
  const failed = results.filter(item => !item.ok).length;
  console.log(`SUMMARY ${results.length - failed}/${results.length} diagnostic assertions passed; scripted outputs are synthetic, not model evidence.`);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
