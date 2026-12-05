import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { drainEnquiryNotifications, parsePrivateChatId } from "./enquiry-delivery.mjs";

const shopId = "a2ce2c90-39e8-4b50-a16e-b9ac08dcd0a9";
const chatId = 123456789;
const token = "123456:abcdefghijklmnopqrstuvwxyzABCDE";

async function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "wakilku-enquiry-delivery-"));
  const dbPath = join(dir, "inbox.sqlite");
  const db = new DatabaseSync(dbPath);
  db.exec(`CREATE TABLE product_enquiries (
    request_id TEXT PRIMARY KEY COLLATE NOCASE, business_id TEXT NOT NULL, product_id TEXT NOT NULL,
    terms_version TEXT NOT NULL, topic TEXT NOT NULL, created_at TEXT NOT NULL
  )`);
  const requestId = randomUUID();
  db.prepare("INSERT INTO product_enquiries VALUES (?, ?, ?, ?, ?, ?)").run(
    requestId, shopId, randomUUID(), "a".repeat(64), "availability", new Date().toISOString(),
  );
  db.close();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const base = { shopId, dbPath, chatId, token };
  return { ...base, requestId };
}

function providerResponse(id = chatId, type = "private") {
  return { ok: true, json: async () => ({ ok: true, result: { message_id: 9, chat: { id, type } } }) };
}

test("claims once, confirms only the matching private Telegram result, and survives restart", async t => {
  const input = await fixture(t);
  const urls = [];
  const fetchImpl = async (url, options) => {
    urls.push(url);
    const message = JSON.parse(options.body);
    assert.equal(message.chat_id, chatId);
    assert.equal(message.text.includes(input.requestId), true);
    assert.equal(message.text.includes("buyer"), false);
    return providerResponse();
  };
  assert.deepEqual(await Promise.all([
    drainEnquiryNotifications({ ...input, fetchImpl }),
    drainEnquiryNotifications({ ...input, fetchImpl }),
  ]), [
    { claimed: 1, sent: 1, ambiguous: 0 },
    { claimed: 0, sent: 0, ambiguous: 0 },
  ]);
  assert.equal(urls.length, 1);
  assert.match(urls[0], /\/bot123456:[^/]+\/sendMessage$/);
  assert.deepEqual(await drainEnquiryNotifications({ ...input, fetchImpl: async () => {
    throw new Error("should_not_retry");
  } }), { claimed: 0, sent: 0, ambiguous: 0 });
});

test("a mismatched provider response is ambiguous and cannot be retried", async t => {
  const input = await fixture(t);
  let calls = 0;
  const fetchImpl = async () => { calls++; return providerResponse(chatId + 1); };
  assert.deepEqual(await drainEnquiryNotifications({ ...input, fetchImpl }),
    { claimed: 1, sent: 0, ambiguous: 1 });
  assert.deepEqual(await drainEnquiryNotifications({ ...input, fetchImpl }),
    { claimed: 0, sent: 0, ambiguous: 0 });
  assert.equal(calls, 1);
});

test("provider outage leaves an ambiguous permanent claim", async t => {
  const input = await fixture(t);
  let calls = 0;
  const fetchImpl = async () => { calls++; throw new Error("timeout"); };
  assert.deepEqual(await drainEnquiryNotifications({ ...input, fetchImpl }),
    { claimed: 1, sent: 0, ambiguous: 1 });
  assert.deepEqual(await drainEnquiryNotifications({ ...input, fetchImpl }),
    { claimed: 0, sent: 0, ambiguous: 0 });
  assert.equal(calls, 1);
});

test("only positive configured private chat IDs are accepted", () => {
  assert.equal(parsePrivateChatId("123"), 123);
  for (const value of ["-123", "0", "1.5", "123abc", "9007199254740992", undefined]) {
    assert.throws(() => parsePrivateChatId(value), { message: "invalid_configuration" });
  }
});
