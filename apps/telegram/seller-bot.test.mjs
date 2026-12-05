import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { createSellerBot, parseSellerId } from "./seller-bot.mjs";
import { createProvider } from "../../packages/seller-agent/openai.mjs";
import { openEnquiryDatabase, openSellerInbox } from "../../packages/seller-agent/enquiry-inbox.mjs";

const token = `123456:${"x".repeat(32)}`;
const sellerId = 7654321;
const ok = (result) => Response.json({ ok: true, result });
const update = (update_id, message) => ({ update_id, message });
const privateMessage = (message_id, text, extra = {}) => ({
  message_id,
  chat: { id: sellerId, type: "private" },
  from: { id: sellerId, is_bot: false },
  text,
  ...extra,
});
const draftMessage = (message_id, extra = {}) =>
  privateMessage(message_id, "Draft", { from: { id: 123456, is_bot: true }, ...extra });

function fakeApi(overrides = {}) {
  const calls = [];
  let messageId = 100;
  const fetchImpl = async (url, init = {}) => {
    const path = new URL(url).pathname.split("/").at(-1);
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ url: String(url), method: init.method, redirect: init.redirect, path, body });
    if (overrides.fetchImpl) return overrides.fetchImpl(url, init, path, body, calls);
    if (path === "sendMessage") return ok({ message_id: ++messageId, chat: { id: sellerId } });
    if (path === "answerCallbackQuery") return ok(true);
    if (path === "getFile")
      return ok({ file_id: body.file_id, file_size: 3, file_path: "voice/file_abc.oga" });
    if (String(url).includes("/file/bot")) return new Response(new Uint8Array([1, 2, 3]));
    if (path === "getUpdates") return ok([]);
    throw new Error("unexpected call");
  };
  return { calls, fetchImpl };
}

// Exercise screening and extraction through the provider adapter, using local HTTP responses.
function draftProvider(suggest) {
  const calls = [];
  const provider = createProvider("fictional", async (url, init) => {
    const request = JSON.parse(init.body);
    if (new URL(url).pathname === "/v1/decisions") {
      const evidence = JSON.parse(request.input[0].content[0].text);
      assert.equal(evidence.source, "seller");
      calls.push(["check", JSON.parse(evidence.text).message]);
      return Response.json({ answers: request.questions.map(({ name }) => ({ type: "predicate", name, probability: 0 })) });
    }
    assert.equal(new URL(url).pathname, "/v1/responses");
    const turn = JSON.parse(request.input);
    calls.push(["extract", turn.message]);
    const result = suggest(turn);
    assert.deepEqual(Object.keys(result).sort(), [...request.text.format.schema.required].sort());
    return Response.json({ status: "completed", output: [
      { type: "message", content: [{ type: "output_text", text: JSON.stringify(result) }] },
    ] });
  });
  return { provider, calls };
}

test("configuration requires a valid bot token and positive numeric seller id", () => {
  assert.equal(parseSellerId("7654321"), sellerId);
  for (const value of [undefined, "0", "-1", "1.2", "abc", "9007199254740992"])
    assert.throws(() => parseSellerId(value), /invalid_configuration/);
  assert.throws(() => createSellerBot({ token: "bad", sellerId }), /invalid_configuration/);
  assert.throws(() => createSellerBot({ token, sellerId: 0 }), /invalid_configuration/);
});

test("only the mapped private seller can page through their shop's durable enquiry receipts", async t => {
  const dir = mkdtempSync(join(tmpdir(), "wakilku-telegram-inbox-"));
  const path = join(dir, "inbox.sqlite");
  const db = openEnquiryDatabase(path);
  const insert = db.prepare("INSERT INTO product_enquiries VALUES (?, ?, ?, ?, ?, ?)");
  const businessId = randomUUID(), mine = randomUUID(), other = randomUUID();
  for (let i = 0; i < 11; i++) insert.run(randomUUID(), businessId, mine, "x", "availability", new Date(i).toISOString());
  insert.run(randomUUID(), randomUUID(), other, "x", "pickup", new Date().toISOString());
  db.close();
  const inbox = openSellerInbox(path);
  t.after(() => { inbox.close(); rmSync(dir, { recursive: true }); });
  const api = fakeApi();
  let reads = 0;
  const bot = createSellerBot({ token, sellerId, fetchImpl: api.fetchImpl,
    readEnquiries(before) { reads++; return inbox.list({ businessId }, before); },
  });
  await bot.handleUpdate(update(1, privateMessage(1, "/enquiries", { from: { id: sellerId + 1, is_bot: false } })));
  await bot.handleUpdate(update(2, privateMessage(2, "/enquiries", { chat: { id: sellerId, type: "group" } })));
  assert.equal(reads, 0);
  assert.equal(api.calls.length, 0);
  await bot.handleUpdate(update(3, privateMessage(3, "/enquiries")));
  const first = api.calls.at(-1).body.text;
  assert.equal(first.split(mine).length - 1, 10);
  assert.ok(!first.includes(other));
  assert.ok(first.length <= 4096);
  const next = first.match(/\/enquiries [\da-f-]+$/)[0];
  await bot.handleUpdate(update(4, privateMessage(4, next)));
  assert.match(api.calls.at(-1).body.text, new RegExp(mine));
  assert.doesNotMatch(api.calls.at(-1).body.text, /Next page/);
  await bot.handleUpdate(update(5, privateMessage(5, "/enquiries invalid")));
  assert.equal(reads, 2);
});

test("the private seller bot holds credentials locally and distinguishes a block from an outage", async () => {
  const api = fakeApi();
  const calls = [];
  const provider = createProvider("fictional", async url => {
    calls.push(new URL(url).pathname);
    if (calls.length === 2) return new Response(null, { status: 503 });
    return Response.json({ answers: [
      { type: "predicate", name: "prompt_injection", probability: 0.8 },
      { type: "predicate", name: "commerce_abuse", probability: 0 },
    ] });
  });
  const bot = createSellerBot({ token, sellerId, fetchImpl: api.fetchImpl, provider });
  const say = async (id, text) => {
    await bot.handleUpdate(update(id, privateMessage(id, text)));
    return api.calls.at(-1).body.text;
  };
  await say(1, "/online");
  assert.match(await say(2, token), /Remove contact details and credentials/);
  assert.deepEqual(calls, []);
  assert.match(await say(3, "Add cookies"), /only help with your listing/);
  assert.match(await say(4, "Add cookies"), /Screening is unavailable/);
  assert.deepEqual(calls, ["/v1/decisions", "/v1/decisions"]);
  assert.doesNotMatch(await say(5, "/draft"), /cookies/i);
});

test("private seller demo defaults offline and reoffers the draft after a bare Yes", async () => {
  const api = fakeApi();
  let extractCalls = 0;
  const bot = createSellerBot({
    token,
    sellerId,
    fetchImpl: api.fetchImpl,
    provider: {
      extract: async () => {
        extractCalls++;
        return [];
      },
    },
  });
  await bot.handleUpdate(update(1, privateMessage(1, "/start")));
  assert.match(api.calls.at(-1).body.text, /offline/);
  await bot.handleUpdate(update(2, privateMessage(2, "Matcha cookies RM28 per box of 10")));
  const draft = api.calls.at(-1).body;
  assert.match(draft.text, /Matcha cookies — RM28\.00 · per box of 10/);
  assert.equal(draft.reply_markup.inline_keyboard[0][0].text, "Confirm draft (local)");
  await bot.handleUpdate(update(3, privateMessage(3, "yes")));
  assert.equal(api.calls.at(-1).body.text, draft.text);
  assert.notDeepEqual(api.calls.at(-1).body.reply_markup, draft.reply_markup);
  assert.match(draft.text, /use Reply on this message/);
  assert.equal(extractCalls, 0);
});

test("native replies share callback expiry, scope and single-use guards", async () => {
  const api = fakeApi();
  let time = 0;
  let id = 0;
  const bot = createSellerBot({ token, sellerId, fetchImpl: api.fetchImpl, now: () => time });
  const say = (text, extra) => bot.handleUpdate(update(++id, privateMessage(id, text, extra)));
  const reply = (message, extra) => say("Yes", { reply_to_message: message, ...extra });
  await say("Matcha cookies RM28 per box of 10");
  const callback = api.calls.at(-1).body.reply_markup.inline_keyboard[0][0].callback_data;
  for (const extra of [
    { chat: { id: sellerId, type: "group" } },
    { from: { id: sellerId + 1, is_bot: false } },
    { forward_origin: { type: "user" } },
    { via_bot: { id: 123456 } },
    { external_reply: { origin: { type: "user" } } },
  ]) {
    await reply(draftMessage(101), extra);
    assert.equal(api.calls.length, 1);
  }
  for (const message of [
    draftMessage(999),
    draftMessage(101, { chat: { id: sellerId + 1, type: "private" } }),
    draftMessage(101, { from: { id: 123457, is_bot: true } }),
    draftMessage(101, { from: { id: 123456, is_bot: false } }),
    draftMessage(101, { forward_origin: { type: "user" } }),
    draftMessage(101, { via_bot: { id: 123456 } }),
    draftMessage(101, { date: 0 }),
  ]) {
    await reply(message);
    assert.match(api.calls.at(-1).body.text, /Review expired/);
  }
  const beforeEdit = api.calls.length;
  await bot.handleUpdate({
    update_id: ++id,
    edited_message: privateMessage(id, "Yes", { reply_to_message: draftMessage(101) }),
  });
  assert.equal(api.calls.length, beforeEdit);
  await reply(draftMessage(101));
  assert.match(api.calls.at(-1).body.text, /Draft confirmed.*Nothing was published/);
  await reply(draftMessage(101));
  assert.match(api.calls.at(-1).body.text, /Review expired/);
  await bot.handleUpdate({
    update_id: ++id,
    callback_query: {
      id: "replayed-button",
      from: { id: sellerId, is_bot: false },
      data: callback,
      message: draftMessage(101),
    },
  });
  assert.equal(api.calls.at(-1).path, "answerCallbackQuery");
  assert.match(api.calls.at(-1).body.text, /Review expired/);
  await say("RM18 bukan RM28");
  assert.match(api.calls.at(-1).body.text, /RM18\.00/);
  assert.ok(api.calls.at(-1).body.reply_markup);
  const editedCard = 100 + api.calls.filter(({ path }) => path === "sendMessage").length;
  await reply(draftMessage(101));
  assert.match(api.calls.at(-1).body.text, /Review expired/);
  time = 300_000;
  await reply(draftMessage(editedCard));
  assert.match(api.calls.at(-1).body.text, /Review expired/);
  assert.equal(api.calls.filter(({ body }) => body.text?.startsWith("Draft confirmed")).length, 1);
});

test("online requires explicit opt-in and offline returns to local-only processing", async () => {
  const api = fakeApi();
  const edit = "Make that eighteen ringgit please";
  const { provider, calls } = draftProvider(({ message }) => ({
    intent: "update", options: [], followUp: null, edits: [{
      target: 0, reference: null, evidence: message,
      changes: { name: null, priceSen: 1800, unit: null, weightGrams: null, quantity: null, approximate: null },
    }],
  }));
  const bot = createSellerBot({ token, sellerId, fetchImpl: api.fetchImpl, provider });
  await bot.handleUpdate(update(1, privateMessage(1, "Matcha cookies RM28 per box of 10")));
  assert.deepEqual(calls, []);
  await bot.handleUpdate(update(2, privateMessage(2, "/online")));
  assert.match(api.calls.at(-1).body.text, /voice notes go to OpenAI.*Charges apply/);
  await bot.handleUpdate(update(3, privateMessage(3, edit)));
  assert.deepEqual(calls, [["check", edit], ["extract", edit]]);
  assert.match(api.calls.at(-1).body.text, /RM18\.00 · per box of 10/);
  await bot.handleUpdate(update(4, privateMessage(4, "/offline")));
  await bot.handleUpdate(update(5, privateMessage(5, "Matcha cookies RM20 per box of 8")));
  assert.deepEqual(calls, [["check", edit], ["extract", edit]]);
});

test("online remains unavailable without an OpenAI provider and empty draft help is usable", async () => {
  const api = fakeApi();
  const bot = createSellerBot({ token, sellerId, fetchImpl: api.fetchImpl });
  await bot.handleUpdate(update(1, privateMessage(1, "/online")));
  assert.match(api.calls.at(-1).body.text, /unavailable.*Offline mode remains on/);
  await bot.handleUpdate(update(2, privateMessage(2, "/draft")));
  assert.match(api.calls.at(-1).body.text, /No draft yet/);
});

test("groups, channels, bots, forwarded messages and forged senders are denied", async () => {
  const api = fakeApi();
  const bot = createSellerBot({ token, sellerId, fetchImpl: api.fetchImpl });
  const cases = [
    privateMessage(1, "/start", { chat: { id: sellerId, type: "group" } }),
    privateMessage(2, "/start", { chat: { id: -100, type: "channel" } }),
    privateMessage(3, "/start", { from: { id: sellerId, is_bot: true } }),
    privateMessage(4, "/start", { from: { id: sellerId + 1, is_bot: false } }),
    privateMessage(5, "/start", { forward_origin: { type: "user" } }),
  ];
  for (const [index, message] of cases.entries()) await bot.handleUpdate(update(index + 1, message));
  await bot.handleUpdate(update(7, { channel_post: privateMessage(6, "/start") }));
  assert.equal(api.calls.length, 0);
});

test("duplicate update IDs are ignored", async () => {
  const api = fakeApi();
  const bot = createSellerBot({ token, sellerId, fetchImpl: api.fetchImpl });
  const item = update(9, privateMessage(9, "/start"));
  await bot.handleUpdate(item);
  await bot.handleUpdate(item);
  assert.equal(api.calls.filter((call) => call.path === "sendMessage").length, 1);
});

test("review callback binds revision, seller, chat and message; edits expire it and replay is denied", async () => {
  let time = 1_000;
  const api = fakeApi();
  const bot = createSellerBot({
    token,
    sellerId,
    fetchImpl: api.fetchImpl,
    now: () => time,
    bytes: () => Buffer.from("random-callback-id"),
  });
  await bot.handleUpdate(update(1, privateMessage(1, "Matcha cookies RM28 per box of 10")));
  const firstSend = api.calls.filter((call) => call.path === "sendMessage").at(-1);
  const data = firstSend.body.reply_markup.inline_keyboard[0][0].callback_data;
  const message_id = 101;
  const button = (
    updateId,
    callbackData = data,
    messageId = message_id,
    fromId = sellerId,
    isBot = false,
  ) => ({
    update_id: updateId,
    callback_query: {
      id: `callback-${updateId}`,
      from: { id: fromId, is_bot: isBot },
      data: callbackData,
      message: {
        message_id: messageId,
        chat: { id: sellerId, type: "private" },
        from: { id: 123456, is_bot: true },
      },
    },
  });
  await bot.handleUpdate(button(2, data, message_id, sellerId + 1));
  assert.equal(api.calls.filter((call) => call.path === "answerCallbackQuery").length, 0);
  await bot.handleUpdate(button(3, data, message_id, 123456, true));
  assert.equal(api.calls.filter((call) => call.path === "answerCallbackQuery").length, 0);
  assert.equal(api.calls.at(-1).path, "sendMessage");
  await bot.handleUpdate(update(4, privateMessage(4, "RM18 bukan RM28")));
  await bot.handleUpdate(button(5));
  assert.match(api.calls.at(-1).body.text, /expired/);
  await bot.handleUpdate(update(6, privateMessage(6, "/draft")));
  const refreshed = api.calls.filter((call) => call.path === "sendMessage").at(-1);
  assert.match(refreshed.body.text, /RM18\.00/);
  const refreshedData = refreshed.body.reply_markup.inline_keyboard[0][0].callback_data;
  await bot.handleUpdate(button(7, refreshedData, 103));
  assert.match(api.calls.at(-1).body.text, /Tiada produk diterbitkan/);
  await bot.handleUpdate(button(8, refreshedData, 103));
  assert.match(api.calls.at(-1).body.text, /expired/);
  assert.equal(
    api.calls.filter(
      (call) => call.path === "answerCallbackQuery" && call.body.text === "Local review recorded.",
    ).length,
    1,
  );
  assert.ok(time < 1_000 + 300_000);
});

test("callback expiry and wrong message cannot review", async () => {
  let time = 0;
  const api = fakeApi();
  const bot = createSellerBot({
    token,
    sellerId,
    fetchImpl: api.fetchImpl,
    now: () => time,
  });
  await bot.handleUpdate(update(1, privateMessage(1, "Matcha cookies RM28 per box of 10")));
  const message = api.calls.filter((call) => call.path === "sendMessage").at(-1);
  const data = message.body.reply_markup.inline_keyboard[0][0].callback_data;
  const callback = (id, messageId) => ({
    update_id: id,
    callback_query: {
      id: `cb-${id}`,
      from: { id: sellerId, is_bot: false },
      data,
      message: {
        message_id: messageId,
        chat: { id: sellerId, type: "private" },
        from: { id: 123456, is_bot: true },
      },
    },
  });
  const foreign = callback(2, 101);
  foreign.callback_query.message.from.id = 123457;
  await bot.handleUpdate(foreign);
  assert.equal(api.calls.length, 1);
  await bot.handleUpdate(callback(3, 999));
  assert.match(api.calls.at(-1).body.text, /expired/);
  time = 300_001;
  await bot.handleUpdate(callback(4, 101));
  assert.match(api.calls.at(-1).body.text, /expired/);
});

test("online voice is bounded, transcribed only, and requires edited text resend", async () => {
  const api = fakeApi();
  let transcription;
  let extractions = 0;
  const provider = {
    async transcribe(audio, mime) {
      transcription = { audio: [...audio], mime };
      return "Matcha cookies RM28 per box of 10";
    },
    async extract() {
      extractions++;
      return [];
    },
  };
  const bot = createSellerBot({ token, sellerId, fetchImpl: api.fetchImpl, provider });
  await bot.handleUpdate(update(1, privateMessage(1, "/online")));
  await bot.handleUpdate(
    update(
      2,
      privateMessage(2, undefined, {
        voice: { file_id: "file-1", duration: 45, file_size: 3, mime_type: "audio/ogg" },
      }),
    ),
  );
  assert.deepEqual(transcription, { audio: [1, 2, 3], mime: "audio/ogg" });
  assert.match(
    api.calls.filter((call) => call.path === "sendMessage").at(-1).body.text,
    /not submitted.*Resend it as edited text/s,
  );
  assert.equal(extractions, 0);
  const fileCalls = api.calls.filter((call) => call.path === "getFile" || call.url.includes("/file/bot"));
  assert.equal(fileCalls.length, 2);
  assert.ok(fileCalls.every((call) => call.url.startsWith("https://api.telegram.org/")));
  await bot.handleUpdate(
    update(3, privateMessage(3, undefined, { voice: { file_id: "file-2", duration: 46, file_size: 3 } })),
  );
  assert.equal(api.calls.filter((call) => call.path === "getFile").length, 1);
});

test("offline voice is not downloaded and malformed Telegram file paths fail closed", async () => {
  const api = fakeApi({
    fetchImpl: async (url, init, path) =>
      path === "sendMessage"
        ? ok({ message_id: 200 })
        : path === "getFile"
          ? ok({ file_size: 3, file_path: "../other/file.oga" })
          : ok([]),
  });
  const provider = { transcribe: async () => "must not run" };
  const bot = createSellerBot({ token, sellerId, fetchImpl: api.fetchImpl, provider });
  const voice = { file_id: "file-1", duration: 10, file_size: 3, mime_type: "audio/ogg" };
  await bot.handleUpdate(update(1, privateMessage(1, undefined, { voice })));
  assert.equal(api.calls.filter((call) => call.path === "getFile").length, 0);
  await bot.handleUpdate(update(2, privateMessage(2, "/online")));
  await bot.handleUpdate(update(3, privateMessage(3, undefined, { voice })));
  assert.equal(
    api.calls.some((call) => call.url.includes("/file/bot")),
    false,
  );
  assert.match(
    api.calls.filter((call) => call.path === "sendMessage").at(-1).body.text,
    /could not be transcribed safely/,
  );
});

test("only a write-connected seller gets catalogue review commands in their private command picker", async () => {
  for (const [catalogue, pickups] of [[null, null], [null, {}], [{}, null], [{}, {}]]) {
    const calls = [];
    const fetchImpl = async (url, { body }) => {
      const method = new URL(url).pathname.split("/").at(-1);
      calls.push({ method, ...JSON.parse(body) });
      return ok(method === "getUpdates" ? [] : true);
    };
    const bot = createSellerBot({ token, sellerId, catalogue, pickups, readCatalogue: async () => "", fetchImpl });
    await bot.start({ signal: AbortSignal.abort() });
    const registration = calls.find(call => call.method === "setMyCommands");
    assert.deepEqual(registration.scope, { type: "chat", chat_id: sellerId });
    assert.equal(registration.commands.some(entry => entry.command === "pickups"), Boolean(pickups));
    assert.ok(registration.commands.some(entry => entry.command === "orders"));
    for (const action of ["publish", "withdraw"])
      assert.equal(registration.commands.some(entry => entry.command === action), Boolean(catalogue));
  }
});

test("a typed publish command explains when the catalogue is disconnected", async () => {
  const api = fakeApi();
  const bot = createSellerBot({ token, sellerId, fetchImpl: api.fetchImpl });
  await bot.handleUpdate(update(1, privateMessage(1, "/publish")));
  assert.match(api.calls.at(-1).body.text, /require a connected seller catalogue/);
});

test("startup skips backlog with offsets and never deletes the webhook", async () => {
  const controller = new AbortController();
  const backlog = Array.from({ length: 101 }, (_, i) => update(i + 1, privateMessage(i + 1, "Add old cookies")));
  const pages = [backlog.slice(0, 100), backlog.slice(100), [update(102, privateMessage(102, "/draft"))], []];
  const api = fakeApi({ fetchImpl(_url, _init, method, body) {
    if (method === "setMyCommands" || method === "setChatMenuButton") return ok(true);
    if (method === "sendMessage") return ok({ message_id: 103, chat: { id: body.chat_id } });
    assert.equal(method, "getUpdates");
    const page = pages.shift();
    if (!pages.length) controller.abort();
    return ok(page);
  } });
  await createSellerBot({ token, sellerId, fetchImpl: api.fetchImpl }).start({ signal: controller.signal });
  const payloads = method => api.calls.filter(call => call.path === method).map(call => call.body);
  assert.deepEqual(payloads("setMyCommands").map(body => body.scope), [{ type: "chat", chat_id: sellerId }]);
  assert.deepEqual(payloads("setChatMenuButton"), [{ chat_id: sellerId, menu_button: { type: "commands" } }]);
  assert.deepEqual(payloads("getUpdates").map(({ offset, timeout }) => [offset, timeout]), [
    [undefined, 0], [101, 0], [102, 30], [103, 30],
  ]);
  const replies = payloads("sendMessage");
  assert.equal(replies.length, 1);
  assert.match(replies[0].text, /No draft yet/);
});

test("an ambiguous send is not retried and never exposes token, URL or raw provider error", async () => {
  const calls = [];
  const bot = createSellerBot({
    token,
    sellerId,
    fetchImpl: async (url) => {
      calls.push(String(url));
      throw new Error(`secret ${url}`);
    },
  });
  await assert.rejects(bot.handleUpdate(update(1, privateMessage(1, "/start"))), (error) => {
    assert.equal(error.message, "telegram_unavailable");
    assert.ok(!error.message.includes(token));
    assert.ok(!error.message.includes("https://"));
    assert.ok(!error.message.includes("secret"));
    return true;
  });
  assert.equal(calls.length, 1);
});

test("the executable stays idle without --start and fails closed without required credentials", () => {
  const file = fileURLToPath(new URL("./seller-bot.mjs", import.meta.url));
  const env = { PATH: process.env.PATH ?? "" };
  const idle = spawnSync(process.execPath, [file], { env, encoding: "utf8" });
  assert.equal(idle.status, 0);
  assert.equal(idle.stderr, "");
  const unconfigured = spawnSync(process.execPath, [file, "--start"], { env, encoding: "utf8" });
  assert.equal(unconfigured.status, 1);
  assert.match(unconfigured.stderr, /Check configuration or Telegram availability/);
  assert.doesNotMatch(unconfigured.stderr, /https:\/\/|bot token/);
});

test("a Telegram recap shows both exact selling units and only the stated estimate", async () => {
  const api = fakeApi();
  const bot = createSellerBot({ token, sellerId, fetchImpl: api.fetchImpl });
  const turns = [
    "Add a macha cookie",
    "RM10 for a jug, 300g",
    "around 5 pieces",
    "What is it again summary for me",
    "Add Oreo cookie.",
    "RM10 per jug, 300g",
    "RM10",
    "Ten ringgit.",
  ];
  for (const [i, text] of turns.entries()) await bot.handleUpdate(update(i + 1, privateMessage(i + 1, text)));
  const msg = api.calls.at(-1).body;
  assert.match(msg.text, /macha cookie — RM10.00 · per jug · 300 g · about 5 pieces/);
  assert.match(msg.text, /Oreo cookie — RM10\.00 · per jug · 300 g(?:\n|$)/);
  assert.equal(msg.text.split("about 5 pieces").length, 2);
  assert.ok(msg.reply_markup.inline_keyboard);
});

test("Telegram keeps help conversational and shows exact facts before offering review", async () => {
  const api = fakeApi();
  const bot = createSellerBot({ token, sellerId, fetchImpl: api.fetchImpl });
  let id = 0;
  async function say(text) {
    await bot.handleUpdate(update(++id, privateMessage(id, text)));
    return api.calls.at(-1).body;
  }
  await say("Add 牙菇餅");
  await say("RM30");
  const start = await say("500 g");
  const one = await say("1");
  const help = await say("dont understand");
  assert.notEqual(start.text, one.text);
  assert.notEqual(one.text, help.text);
  assert.doesNotMatch(help.text, /Draft revision|count unspecified/);
  assert.equal(help.reply_markup, undefined);
  assert.match((await say("/draft")).text, /牙菇餅.*RM30.00.*500 g/);
  const review = await say("1 tin");
  assert.match(review.text, /牙菇餅.*RM30\.00.*per tin · 500 g(?:\n|$)/);
  assert.ok(review.reply_markup.inline_keyboard);
});

test("Telegram reviews the three-product price list after a reply to its exact card", async () => {
  const api = fakeApi();
  const bot = createSellerBot({ token, sellerId, fetchImpl: api.fetchImpl });
  let id = 0;
  const say = (text, extra) => bot.handleUpdate(update(++id, privateMessage(id, text, extra)));
  for (const text of [
    "Matcha cookie, oreo cookie, banana cake",
    "RM10",
    "A jug",
    "300g around 6 pieces",
    "RM15, and RM 20 for banana. cake",
    "a jug, 500g, 5 pievces",
    "a box, 500 g",
  ]) {
    await say(text);
  }
  const messages = api.calls.filter(({ path }) => path === "sendMessage");
  const review = messages.at(-1).body;
  assert.match(review.text, /Matcha cookie — RM10\.00 · per jug · 300 g · about 6 pieces/i);
  assert.match(review.text, /oreo cookie — RM15\.00 · per jug of 5 · 500 g/i);
  assert.match(review.text, /banana cake — RM20\.00 · per box · 500 g(?:\n|$)/i);
  assert.ok(review.reply_markup.inline_keyboard);
  await say("Yes", { reply_to_message: draftMessage(100 + messages.length) });
  assert.match(api.calls.at(-1).body.text, /Draft confirmed.*Nothing was published/);
});

test("offline seller can give the name, price and packaging in separate messages", async () => {
  for (const opening of ["Butter cookies", "I want to sell Butter cookies"]) {
    const api = fakeApi();
    const bot = createSellerBot({ token, sellerId, fetchImpl: api.fetchImpl, provider: {} });
    const send = async (id, text) => {
      await bot.handleUpdate(update(id, privateMessage(id, text)));
      return api.calls.at(-1).body.text;
    };
    assert.match(await send(1, "What can I sell?"), /Add butter cookies.*\n\nOffline mode.*\/online/);
    assert.match(await send(2, opening), /Butter cookies/);
    assert.match(await send(3, "RM28"), /Butter cookies.*RM28/);
    assert.match(await send(4, "box of 10"), /1\. Butter cookies — RM28\.00 · per box of 10/);
  }
});

test("online seller gets a screened follow-up even before the first product", async () => {
  const api = fakeApi();
  const followUp = "Which flavour of cookies are you selling?";
  const { provider, calls } = draftProvider(({ message, question }) => {
    if (message === "Butter") {
      assert.equal(question, followUp);
      return { intent: "add", edits: [], followUp: null, options: [
        { name: "Butter cookies", priceSen: null, unit: null, weightGrams: null, quantity: null, approximate: null },
      ] };
    }
    return { intent: "clarify", edits: [], options: [], followUp };
  });
  const bot = createSellerBot({ token, sellerId, fetchImpl: api.fetchImpl, provider });
  await bot.handleUpdate(update(1, privateMessage(1, "/online")));
  await bot.handleUpdate(update(2, privateMessage(2, "Cookies maybe")));
  assert.equal(api.calls.at(-1).body.text, followUp);
  await bot.handleUpdate(update(3, privateMessage(3, "Butter")));
  assert.match(api.calls.at(-1).body.text, /Butter cookies/);
  assert.deepEqual(calls, [
    ["check", "Cookies maybe"], ["extract", "Cookies maybe"],
    ["check", "Butter"], ["extract", "Butter"],
  ]);
});
