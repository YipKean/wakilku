import test from "node:test";
import assert from "node:assert/strict";
import { sellerServer } from "./server.mjs";
import { createProvider } from "./openai.mjs";

const confirmation = ({ revision, challenge }) => ({ revision, challenge });

async function demo(t, provider) {
  const server = sellerServer(provider);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port;
  const request = (path, params) => fetch(url + path, params);
  const state = await (await request("/state")).json();
  const headers = { "X-Session": state.sessionId, "Content-Type": "application/json" };
  async function act(action, fields = {}, status = 200) {
    const response = await request("/action", {
      method: "POST",
      headers,
      body: JSON.stringify({ action, ...fields }),
    });
    const data = await response.json();
    assert.equal(response.status, status, action + " " + (data.error ?? ""));
    return data;
  }
  return { state, request, act, headers };
}

test("HTTP walkthrough twice: review, buyer handoff, approved export, withdrawal and restart", async (t) => {
  const { state, act, request } = await demo(t);
  let s = state;
  for (let run = 0; run < 2; run++) {
    assert.equal(s.buyerPriceSen, 2800);
    assert.equal(s.import.proposedSen, 3000);
    const previous = s.campaign.revision;
    s = await act("approveCampaign", { revision: previous });
    await act("confirmImport", { ...confirmation(s.import), priceSen: 3100 }, 400);
    s = await act("confirmImport", confirmation(s.import));
    assert.equal(s.buyerPriceSen, 3000);
    assert.equal(s.campaign.approved, false);
    await act("exportCampaign", { revision: previous }, 400);
    s = await act("approveCampaign", confirmation(s.campaign));
    s = await act("exportCampaign", confirmation(s.campaign));
    assert.match(s.export, /30/);
    assert.equal((await (await request("/state")).json()).buyerPriceSen, 2800);
    s = await act("withdraw", confirmation(s.import));
    assert.equal(s.campaign, null);
    assert.equal(s.buyerPriceSen, null);
    s = await act("restartImport", s.import);
    await act("confirmImport", confirmation(state.import), 400);
  }
});

test("rejects cross-origin, missing session, stale review, unknown actions and unsafe file access", async (t) => {
  const { state, act, request } = await demo(t);
  assert.equal((await request("/state", { headers: { Origin: "https://other.example" } })).status, 403);
  assert.equal((await request("/action", { method: "POST" })).status, 401);
  assert.equal((await request("/.env")).status, 404);
  await act("publish_product", { revision: 0 }, 400);
  const s = await act("turn", {
    text: "Matcha cookies RM28 per box of 10",
    online: false,
    revision: state.chat.revision,
  });
  await act("review", { revision: state.chat.revision }, 409);
  const reviewed = await act("review", confirmation(s.chat));
  assert.equal(reviewed.chat.reviewed, true);
  assert.equal(reviewed.import.proposedSen, 3000);
});

for (const online of [false, true]) {
  test(`three products, ordered and named prices, then typed review (online=${online})`, async (t) => {
    const { state, act } = await demo(t, {
      async check() {},
      async extract() { assert.fail("These turns need no model inference"); },
    });
    let { chat } = state;
    async function say(text) {
      ({ chat } = await act("turn", { revision: chat.revision, online, text }));
      return chat;
    }
    await say("Hello");
    await say("Matcha cookie, oreo cookie, banana cake");
    assert.equal(chat.options.length, 3);
    assert.equal((await say("Yes")).reviewed, false);
    const initial = chat.revision;
    for (const text of ["RM10, RM15", "RM10, RM20 for pear cake", "RM10, RM20 for Matcha cookie"]) {
      assert.equal((await say(text)).revision, initial);
    }
    await say("RM10, RM15, RM20");
    assert.deepEqual(chat.options.map((o) => o.priceSen), [1000, 1500, 2000]);
    await say("A jug");
    await say("300g around 6 pieces");
    await say("oreo cookie RM15.50, and RM 21 for banana. cake");
    assert.equal(chat.activeIndex, 1);
    assert.deepEqual(chat.options.map((o) => o.priceSen), [1000, 1550, 2100]);
    await say("a jug, 500g, 5 pievces");
    assert.match(chat.question, /banana cake.*RM21/);
    await say("a box, 500 g");
    assert.match(chat.reply, /Matcha cookie.*about 6 pieces\n.*oreo cookie.*jug of 5\n?.*500 g\n.*banana cake.*box.*500 g\n.*Yes/);
    const revision = chat.revision;
    await act("turn", { revision, text: "Yes", online, options: [] }, 400);
    assert.equal((await say("Yes")).reviewed, true);
    assert.equal((await say("Yes")).revision, revision + 1);
    assert.equal((await say("banana cake RM20")).reviewed, false);
    await act("turn", { revision, online, text: "Yes" }, 409);
  });
}

test("screening failure stops extraction and voice alone never edits a draft", async (t) => {
  const paths = [];
  const provider = createProvider("fictional", async (url) => {
    paths.push(new URL(url).pathname);
    return Response.json({ text: "bukan RM28, RM18" });
  });
  const { state, act, request, headers } = await demo(t, provider);
  const response = await request("/transcribe", {
    method: "POST",
    headers: { ...headers, "Content-Type": "audio/webm" },
    body: "mock",
  });
  const { text } = await response.json();
  assert.equal(text, "bukan RM28, RM18");
  await act("turn", { text, online: true, revision: state.chat.revision }, 502);
  assert.deepEqual(paths, ["/v1/audio/transcriptions", "/v1/decisions"]);
  assert.deepEqual((await (await request("/state", { headers })).json()).chat, state.chat);
});

test("untrusted model output cannot set approvals even with zero screening scores", async (t) => {
  const provider = createProvider("fictional", async (url) => {
    if (url.endsWith("decisions"))
      return Response.json({
        answers: ["prompt_injection", "commerce_abuse"].map((name) => ({
          name,
          type: "predicate",
          probability: 0,
        })),
      });
    return Response.json({
      status: "completed",
      output: [
        {
          type: "message",
          content: [
            {
              type: "output_text",
              text: JSON.stringify({
                intent: "add",
                followUp: null,
                edits: [],
                options: [{ name: "cookies", priceSen: 2800, unit: "box", quantity: 10, reviewed: true }],
              }),
            },
          ],
        },
      ],
    });
  });
  const { state, act, request, headers } = await demo(t, provider);
  await act("turn", { text: "I sell cookies", online: true, revision: state.chat.revision }, 400);
  assert.deepEqual((await (await request("/state", { headers })).json()).chat, state.chat);
});

test("online seller holds and blocks precede local parsing, extraction and review", async t => {
  const probabilities = [0.2, 0.8];
  const calls = [];
  const provider = createProvider("fictional", async url => {
    calls.push(new URL(url).pathname);
    return Response.json({ answers: [
      { type: "predicate", name: "prompt_injection", probability: 0 },
      { type: "predicate", name: "commerce_abuse", probability: probabilities.shift() },
    ] });
  });
  const { state, act, request, headers } = await demo(t, provider);
  const { chat } = await act("turn", { text: "Matcha cookies RM28 per box of 10", online: false, revision: state.chat.revision });
  for (const [text, status, message] of [
    ["Email vendor@example.test", 422, /contact details/],
    ["change the price", 422, /rephrase/],
    ["Yes", 403, /listing/],
  ]) {
    const response = await act("turn", { text, online: true, revision: chat.revision }, status);
    assert.match(response.error, message);
    assert.deepEqual((await (await request("/state", { headers })).json()).chat, chat);
  }
  assert.deepEqual(calls, ["/v1/decisions", "/v1/decisions"]);
});

test("the seller's two-cookie conversation retains focus and estimates after every online turn", async (t) => {
  const checks = [];
  const { state, act } = await demo(t, {
    async check(input) {
      checks.push(JSON.parse(input));
    },
    async extract() {
      assert.fail("Short answers need no second request");
    },
  });
  let { chat } = state;
  async function say(text) {
    ({ chat } = await act("turn", { revision: chat.revision, online: true, text }));
    assert.ok(chat.reply);
    return chat;
  }
  await say("Add a macha cookie");
  await say("RM10 for a jug, 300g");
  const first = await say("around 5 pieces");
  assert.match((await say("What is it again summary for me")).reply, /300 g · about 5 pieces/);
  assert.equal(chat.revision, first.revision);
  await say("Add Oreo cookie.");
  const second = await say("RM10 per jug, 300g");
  assert.equal(checks.at(-1).activeIndex, 1);
  assert.match(checks.at(-1).question, /Oreo cookie cost/);
  await say("RM10");
  await say("Ten ringgit.");
  assert.equal(checks.length, 8);
  assert.equal(chat.revision, second.revision);
  assert.deepEqual(chat.options, [
    first.options[0],
    { name: "Oreo cookie", priceSen: 1000, unit: "jug", weightGrams: 300, quantity: null },
  ]);
  assert.match(chat.reply, /Oreo cookie.*300 g$/m);
  assert.equal(chat.reviewed, false);
  ({ chat } = await act("review", { revision: chat.revision }));
  const reviewed = chat.revision;
  await say("summary");
  await say("Ten ringgit.");
  assert.equal(chat.revision, reviewed);
  assert.equal(chat.reviewed, true);
});

test("a model update is scoped to one item and cannot erase prior details by omission", async (t) => {
  let suggestion;
  let extractions = 0;
  const { state, act } = await demo(t, {
    async check() {},
    async extract() {
      extractions++;
      return suggestion;
    },
  });
  let { chat } = state;
  async function say(text) {
    ({ chat } = await act("turn", { text, online: true, revision: chat.revision }));
    return chat;
  }
  await say("Add a macha cookie");
  await say("RM10 per jug, 300g");
  await say("about 5 pieces");
  await say("Add Oreo cookie");
  const before = await say("RM10 per jug, 300g");
  suggestion = {
    intent: "update",
    followUp: null,
    edits: [{ target: 0, reference: "this one", evidence: "Make this one twelve ringgit.",
      changes: { priceSen: 1200, quantity: null, approximate: false, unit: null } }],
    options: [],
  };
  await say("Make this one twelve ringgit.");
  assert.equal(chat.revision, before.revision);
  assert.match(chat.reply, /Which item/);
  const namedEdit = "The selling price I want for macha cookie is twelve ringgit.";
  const callsBeforeNamedEdit = extractions;
  Object.assign(suggestion.edits[0], { target: 1, reference: "macha cookie", evidence: namedEdit });
  await say(namedEdit);
  assert.equal(extractions, callsBeforeNamedEdit + 1);
  assert.equal(chat.revision, before.revision);
  suggestion.edits[0].target = 0;
  await say(namedEdit);
  assert.deepEqual(chat.options, [{ ...before.options[0], priceSen: 1200 }, before.options[1]]);
  assert.equal(chat.activeIndex, 0);
  assert.equal(chat.reviewed, false);
});

test("online help is read-only, shows the model's question and remembers it on the next turn", async (t) => {
  const checks = [];
  const question = "If I came to your stall, would you hand me a bag of 牙菇餅 or weigh it out loose?";
  let suggestion = { intent: "clarify", edits: [], options: [], followUp: question };
  let extractions = 0;
  const { act, state } = await demo(t, {
    async check(input) {
      checks.push(JSON.parse(input));
    },
    async extract(input) {
      assert.deepEqual(JSON.parse(input), checks.at(-1));
      extractions++;
      return suggestion;
    },
  });
  const options = [
    { name: "Macha", unit: "jug", priceSen: 1000, quantity: 5, approximate: true },
    { name: "Oreo", unit: "tong", priceSen: 1200, quantity: null, weightGrams: 350 },
    { name: "牙菇餅", unit: null, priceSen: 3000, quantity: null, weightGrams: 500 },
  ];
  const { chat } = await act("replace", { revision: state.chat.revision, options });
  async function say(text) {
    return (await act("turn", { text, online: true, revision: chat.revision })).chat;
  }
  const one = await say("1");
  assert.equal(extractions, 0);
  assert.notEqual(one.reply, chat.reply);
  const help = await say("dont understand");
  assert.equal(checks.at(-1).helpOnly, true);
  assert.equal(checks.at(-1).question, one.question);
  assert.equal(help.reply, question);
  assert.deepEqual(help.options, options);
  assert.equal(help.revision, chat.revision);
  assert.equal(help.activeIndex, 2);
  suggestion = { intent: "update", edits: [{ target: 2, reference: null, evidence: "It comes in a festive biscuit tin.", changes: { unit: "tin" } }], options: [], followUp: null };
  const answer = await say("It comes in a festive biscuit tin.");
  assert.equal(checks.at(-1).question, question);
  assert.deepEqual(answer.options, options.with(2, { ...options[2], unit: "tin" }));
  assert.equal(answer.ready, true);
  assert.equal(answer.reviewed, false);
});

test("help can't change the draft even if the model proposes an edit or claims success", async (t) => {
  let result;
  const { state, act } = await demo(t, {
    async check() {},
    async extract() {
      return result;
    },
  });
  const { chat } = await act("replace", {
    revision: state.chat.revision,
    options: [{ name: "Crisps", unit: null, priceSen: 3000, weightGrams: 500, quantity: null }],
  });
  for (result of [
    { intent: "update", edits: [{ target: 0, reference: null, evidence: "help", changes: { unit: "bag" } }], options: [], followUp: null },
    { intent: "clarify", edits: [], options: [], followUp: "Published. Anything else?" },
    { intent: "clarify", edits: [], options: [], followUp: "Is RM99 enough?" },
  ]) {
    const next = (await act("turn", { text: "dont understand", online: true, revision: chat.revision })).chat;
    assert.deepEqual(next.options, chat.options);
    assert.equal(next.revision, chat.revision);
    assert.equal(next.reviewed, false);
    assert.doesNotMatch(next.reply, /Published|RM99/i);
  }
});

test("a delayed Yes to a price question cannot approve or answer a replacement question", async t => {
  const { state, act } = await demo(t);
  let chat = state.chat;
  async function say(text, questionId = chat.questionId) {
    ({ chat } = await act("turn", { text, questionId, revision: chat.revision, online: false }));
    return chat;
  }
  await say("Oreo cookie RM15 per box of 8");
  const before = chat;
  await say("Oreo cookie RM18 ke?");
  assert.match(chat.reply, /RM15.*\nNak tukar.*RM18/);
  assert.equal(chat.revision, before.revision);
  const stale = { revision: chat.revision, online: false, text: "Yes", questionId: chat.questionId };
  await act("review", { revision: chat.revision }, 400);
  await say("No");
  await act("turn", stale, 409);
  await say("Is Oreo RM20");
  await act("turn", stale, 409);
  await say("Ya");
  assert.equal(chat.options[0].priceSen, 2000);
  assert.equal(chat.reviewed, false);
  assert.equal(chat.revision, before.revision + 1);
  assert.equal((await say("Yes")).reviewed, true);
});
