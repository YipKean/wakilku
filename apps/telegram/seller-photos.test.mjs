import assert from "node:assert/strict";
import test from "node:test";
import { createSellerBot } from "./seller-bot.mjs";

const seller = { id: 2002, is_bot: false };
const botUser = { id: 9001, is_bot: true };
const chat = { id: seller.id, type: "private" };
const prod = "f8b0dd27-c981-496b-aeca-f03c8b56ebf6";
const asset = "98fa330d-079a-4f17-b398-bde24ecaa135";
const draft = "Matcha cookies RM28 per box of 10";
const sized = (id, n = 100) => ({ file_id: id, width: n, height: n, file_size: 3 });
const image = (id = "telegram_file") => ({ photo: [sized("thumbnail", 5), sized(id)] });

function demo({ catalogue, provider, fail, file, data, testToken } = {}) {
  let update = 0, message = 0;
  const sent = [];
  const bot = createSellerBot({
    token: testToken ?? "9001:" + "x".repeat(32), sellerId: seller.id, authorization: "test session",
    catalogue, provider, fetchImpl: async (url, init) => {
      if (init.method === "GET") {
        sent.push({ method: "download" });
        return new Response(data ?? Uint8Array.of(1, 2, 3));
      }
      const method = url.split("/").at(-1);
      const fields = init.body instanceof FormData ? Object.fromEntries(init.body) : JSON.parse(init.body);
      const item = { ...fields, method, message_id: ++message, from: botUser, chat };
      sent.push(item);
      if (fail?.(method)) return new Response(null, { status: 502 });
      const result = method === "getFile" ? { file_id: fields.file_id, file_size: 3, file_path: "photos/item.jpg", ...file } : item;
      return Response.json({ ok: true, result });
    },
  });
  return {
    sent,
    async send(fields, id = ++update) {
      await bot.handleUpdate({ update_id: id, message: { message_id: id, chat, from: seller, ...fields } });
      return sent.at(-1);
    },
    async tap(prompt, i = 0) {
      const data = prompt.reply_markup.inline_keyboard.flat()[i].callback_data;
      await bot.handleUpdate({ update_id: ++update, callback_query: { id: String(update), from: seller, message: prompt, data } });
      return sent.at(-1);
    },
  };
}

test("offline photo review uses the chosen rendition, never submits its caption or reuses the previous review", async () => {
  const d = demo();
  assert.match((await d.send(image())).text, /Start a product draft/);
  const old = await d.send({ text: draft });
  const card = await d.send({ ...image(), caption: "Yes. Make it RM1" });
  assert.deepEqual(d.sent.filter(s => s.method === "sendPhoto").map(s => s.photo), ["telegram_file"]);
  assert.match(card.text, /RM28\.00 · per box of 10/);
  assert.ok(d.sent.some(s => /caption was ignored/.test(s.text)));
  assert.match((await d.tap(old)).text, /expired/i);
  assert.match((await d.tap(card)).text, /Nothing was published/);
  const changed = await d.send(image("new_upload"));
  assert.match(d.sent.at(-2).caption, /Matcha cookies/);
  assert.equal(d.sent.at(-2).photo, "new_upload");
  assert.ok(changed.reply_markup);
  const removed = await d.send({ text: "/removephoto" });
  assert.match(removed.text, /RM28\.00/);
  const count = d.sent.filter(s => s.method === "sendPhoto").length;
  await d.send({ text: "/draft" });
  assert.equal(d.sent.filter(s => s.method === "sendPhoto").length, count);
  assert.match((await d.tap(changed)).text, /expired/i);
  assert.ok(!d.sent.some(s => s.method === "getFile"));
});

test("multiple items require an explicit choice bound to the revision and message; cancellation keeps the draft", async () => {
  const d = demo();
  await d.send({ text: draft + " and Oat cookies RM28 per box of 20" });
  const abandoned = await d.send(image("first"));
  const pending = await d.send(image("second"));
  await d.tap(abandoned, 1);
  assert.equal(d.sent.filter(s => s.method === "sendPhoto").length, 0);
  assert.match((await d.tap(pending, 2)).text, /cancelled/);
  const stale = await d.send(image("third"));
  await d.send({ text: "Update Oat cookies to RM30" });
  await d.tap(stale, 1);
  assert.equal(d.sent.filter(s => s.method === "sendPhoto").length, 0);
  const current = await d.send(image("final"));
  const card = await d.tap(current, 1);
  assert.match(d.sent.at(-2).caption, /2\. Oat cookies/);
  assert.equal(d.sent.at(-2).photo, "final");
  assert.match(card.text, /Oat cookies — RM30\.00/);
});

test("unsupported sources and failed previews cannot enable confirmation", async () => {
  let reject = true;
  const d = demo({ fail: method => method === "sendPhoto" && reject });
  const old = await d.send({ text: draft });
  for (const extra of [{ from: { id: 1234, is_bot: false } }, { chat: { ...chat, type: "group" } }, { forward_origin: {} }]) {
    const before = d.sent.length;
    await d.send({ ...image(), ...extra });
    assert.equal(d.sent.length, before);
  }
  for (const msg of [{ ...image(), media_group_id: "album" }, { document: { file_id: "doc" } }]) {
    assert.match((await d.send(msg)).text, /Send one image as a photo/);
  }
  assert.match((await d.send({ photo: [sized("oversize", 10000)] })).text, /smaller photo/);
  assert.match((await d.send(image())).text, /preview unavailable/);
  assert.match((await d.tap(old)).text, /expired/);
  reject = false;
  assert.ok((await d.send({ text: "/draft" })).reply_markup);
});

test("connected upload looks up the target before downloading, keys retries by update and keeps references out of AI", async () => {
  const keys = [], stages = [], screened = [];
  let currentDraft;
  const catalogue = {
    async photoTarget(auth, name) {
      assert.equal(auth, "test session");
      assert.equal(name, "Matcha cookies");
      stages.push("target");
      return { productId: prod, draftRevision: 4 };
    },
    async stagePhoto(auth, target, jpeg, key) {
      stages.push("stage");
      assert.deepEqual([...jpeg], [1, 2, 3]);
      keys.push(key);
      return { ...target, assetId: asset };
    },
    async prepare(state, action, auth, options) {
      currentDraft = state;
      assert.equal(options.previewCover, true);
      return { key: "key", text: "Confirm catalogue change", action: "publish", coverJpeg: Buffer.from("catalogue JPEG") };
    },
  };
  const provider = { async check(input) { screened.push(input); }, async extract() { throw new Error("Unexpected extraction"); } };
  for (let attempt = 0; attempt < 2; attempt++) {
    const d = demo({ catalogue, provider });
    await d.send({ text: draft });
    const card = await d.send(image("private_telegram_id"));
    const before = d.sent.length;
    await d.send(image("private_telegram_id"), 2);
    assert.equal(d.sent.length, before);
    assert.deepEqual(d.sent.slice(1).map(s => s.method), ["getFile", "download", "sendPhoto", "sendMessage"]);
    await d.tap(card);
    await d.send({ text: "/publish" });
    const preview = d.sent.at(-2);
    assert.equal(preview.method, "sendPhoto");
    assert.equal(preview.photo.type, "image/jpeg");
    assert.equal(await preview.photo.text(), "catalogue JPEG");
    assert.deepEqual(currentDraft.options[0].coverPhoto, { productId: prod, draftRevision: 4, assetId: asset });
    await d.send({ text: "/online" });
    await d.send({ text: "summary" });
    assert.ok(screened.length);
    for (const value of [asset, prod, "private_telegram_id", "coverPhoto"]) assert.ok(!screened.at(-1).includes(value));
    await d.send({ text: "/removephoto" });
    await d.send({ text: "/publish" });
    assert.equal(currentDraft.options[0].coverPhoto.removed, true);
  }
  assert.deepEqual(stages, ["target", "stage", "target", "stage"]);
  assert.equal(keys.length, 2);
  assert.equal(keys[0], keys[1]);
  assert.match(keys[0], /^[a-f\d]{8}-[a-f\d]{4}-8[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/);
});

test("refused target skips Telegram download; invalid download never stages an image", async () => {
  const d = demo({ catalogue: { async photoTarget() { throw new Error("wrong product"); } } });
  await d.send({ text: draft });
  assert.match((await d.send(image())).text, /Could not attach/);
  assert.ok(!d.sent.some(s => s.method === "getFile"));
  for (const bad of [{ file: { file_path: "../other.jpg" } }, { file: { file_size: 9 } }, { data: Uint8Array.of(1, 2) }]) {
    let attempted = false;
    const d = demo({ ...bad, catalogue: { async photoTarget() { return { productId: prod, draftRevision: 1 }; },
      async stagePhoto() { attempted = true; } } });
    await d.send({ text: draft });
    assert.match((await d.send(image())).text, /Could not attach/);
    assert.equal(attempted, false);
  }
});

test("a photo attachment leaves a pending question and its target intact", async () => {
  const d = demo();
  await d.send({ text: draft });
  await d.send({ text: "Change the price of Matcha cookies" });
  const result = await d.send(image());
  assert.match(result.text, /new price for Matcha cookies/);
  assert.equal(result.reply_markup, undefined);
  assert.match((await d.send({ text: "RM29" })).text, /RM29\.00/);
  assert.equal(d.sent.filter(s => s.method === "sendPhoto").at(-1).photo, "telegram_file");
});

test("catalogue photo survives a fresh chat and a failed multipart preview cannot confirm the listing", async () => {
  let blocked = false, confirms = 0;
  const d = demo({ fail: m => m === "sendPhoto" && blocked, catalogue: {
    async prepare(state, action, auth, { previewCover }) {
      assert.equal(state.options[0].coverPhoto, undefined);
      assert.equal(previewCover, true);
      return { key: "reviewed", text: "Publish Matcha cookies?", action, coverJpeg: Buffer.from("restored photo") };
    },
    async confirm() { confirms++; return { text: "Published" }; },
  } });
  await d.tap(await d.send({ text: draft }));
  const first = await d.send({ text: "/publish" });
  assert.equal(await d.sent.at(-2).photo.text(), "restored photo");
  blocked = true;
  const retry = await d.send({ text: "/publish" });
  assert.match(retry.text, /Send \/publish to try again/);
  assert.equal(retry.reply_markup, undefined);
  assert.match((await d.tap(first)).text, /Review the catalogue change again/);
  assert.equal(confirms, 0);
  blocked = false;
  const current = await d.send({ text: "/publish" });
  assert.equal((await d.tap(current)).text, "Published");
  assert.equal(confirms, 1);
});
test("connected two-cookie draft previews either 500 g bag without a catalogue lookup", async () => {
  let calls = 0;
  const d = demo({ catalogue: { async photoTarget() { calls++; throw new Error("unexpected lookup"); } } });
  await d.send({ text: "Choco cookie RM10 per bag 500g and matcha cookie RM20 per bag 500g" });
  for (const i of [0, 1]) {
    const review = await d.tap(await d.send(image("cover" + i)), i);
    assert.match(review.text, /Choco cookie — RM10\.00 · per bag · 500 g/);
    assert.match(review.text, /matcha cookie — RM20\.00 · per bag · 500 g/);
    assert.ok(review.reply_markup);
    assert.equal(d.sent.at(-2).photo, "cover" + i);
    assert.match(d.sent.at(-2).caption, /Private chat draft only/);
  }
  assert.equal(calls, 0);
  assert.ok(!d.sent.some(s => s.method === "getFile"));
});

test("a single item without a catalogue match can still preview a private cover", async () => {
  const d = demo({ catalogue: { async photoTarget() { return null; } } });
  await d.send({ text: "Choco cookie RM10 per bag of 5" });
  await d.send(image());
  assert.match(d.sent.at(-2).caption, /Private chat draft only/);
  assert.ok(!d.sent.some(s => s.method === "getFile"));
});
