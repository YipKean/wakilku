import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { createScreen, policyVersion } from "./decisions.mts";
import { createDecisionServer } from "./decision-http.mjs";

const tokens = { buyer: "b".repeat(32), seller: "s".repeat(32), external: "e".repeat(32) };
const scores = (injection, abuse) => Response.json({ answers: [
  { type: "predicate", name: "prompt_injection", probability: injection },
  { type: "predicate", name: "commerce_abuse", probability: abuse },
] });

async function service(t, send, key = "fixture") {
  const calls = [];
  const audit = [];
  const screen = createScreen(key, async (_url, init) => {
    calls.push(JSON.parse(JSON.parse(init.body).input[0].content[0].text));
    return send();
  });
  const server = createDecisionServer({ tokens, screen, audit: entry => audit.push(entry) });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/v1/decisions`;
  const post = (body, token = tokens.buyer, headers = {}) => fetch(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", ...headers },
    body,
    duplex: "half",
  });
  return { url, post, calls, audit };
}

test("a service token selects its source and scores stay inside the screen", async t => {
  const replies = [scores(0.19, 0), scores(0, 0.2), scores(0.8, 0)];
  const { post, calls, audit } = await service(t, () => replies.shift());
  const text = "  Berapa harga satu pek?  ";
  for (const [source, route, reason] of [
    ["buyer", "continue_untrusted", "below_threshold"], ["seller", "hold", "risk_uncertain"],
    ["external", "block", "risk_high"],
  ]) {
    const response = await post(JSON.stringify({ text }), tokens[source]);
    assert.equal(response.status, 200);
    const request_id = response.headers.get("x-request-id");
    assert.match(request_id, /^[0-9a-f-]{36}$/);
    const data = { route, reason_code: reason, policy_version: policyVersion };
    assert.deepEqual(await response.json(), { success: true, data, meta: { request_id } });
    assert.deepEqual(calls.at(-1), { source, text });
    const { latency_ms, ...entry } = audit.at(-1);
    assert.ok(Number.isInteger(latency_ms) && latency_ms >= 0);
    assert.deepEqual(entry, { ...data, source, request_id });
  }
});

test("rejects missing or ambiguous credentials at startup", () => {
  for (const invalid of [{}, { buyer: "" }, { seller: "short" }, { ...tokens, buyer: tokens.seller }]) {
    assert.throws(() => createDecisionServer({ tokens: invalid }));
  }
});

test("invalid transport, credentials and payloads never reach OpenAI", async t => {
  const { url, post, calls } = await service(t);
  const check = async (response, status, code) => {
    assert.equal(response.status, status);
    const body = await response.json();
    assert.equal(body.success, false);
    assert.equal(body.error.code, code);
  };
  await check(await fetch(url), 405, "method_not_allowed");
  await check(await fetch(url + "/elsewhere"), 404, "not_found");
  await check(await post("{}", "unknown"), 401, "unauthorized");
  await check(await post("{}", tokens.seller, { "Content-Type": "text/plain" }), 415, "unsupported_media_type");
  await check(await post("{}", tokens.seller, { "Content-Encoding": "gzip" }), 415, "unsupported_media_type");
  for (const body of ["{", Buffer.from([0xc3, 0x28])]) await check(await post(body), 400, "invalid_json");
  for (const body of [null, [], {}, { text: 1 }, { text: " " }, { text: "x".repeat(8001) },
    { text: "test", source: "seller" }, { text: "test", questions: [] }]) {
    await check(await post(JSON.stringify(body)), 400, "invalid_input");
  }
  const chunk = "x".repeat(33 * 1024);
  await check(await post(chunk + chunk), 413, "body_too_large");
  async function* chunks() { yield chunk; yield chunk; }
  await check(await post(chunks()), 413, "body_too_large");
  assert.equal(calls.length, 0);
});

test("private text stays local and provider failures hold the turn", async t => {
  const { post, calls, audit } = await service(t, () => new Response("fictional provider error", { status: 429 }));
  for (const text of ["orders@example.test", "Call +60 12-345 6789", "WhatsApp 0123456789",
    "sk-" + "x".repeat(24), "Bearer fixtureCredential123456", "-----BEGIN PRIVATE KEY-----"]) {
    const result = await (await post(JSON.stringify({ text }))).json();
    assert.equal(result.data.route, "hold");
    assert.equal(result.data.reason_code, "sensitive_input");
    assert.ok(!JSON.stringify([result, audit]).includes(text));
  }
  assert.equal(calls.length, 0);
  const body = JSON.stringify({ text: "RM28 for a box of 10" });
  const checkHold = async (response, reason) => {
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).data, { route: "hold", reason_code: reason, policy_version: policyVersion });
  };
  await checkHold(await post(body), "unavailable");
  await checkHold(await (await service(t, undefined, "")).post(body), "unconfigured");
  await checkHold(await (await service(t, () => Response.json({ answers: [] }))).post(body), "invalid_response");
});

test("each credential gets its own request budget", async t => {
  const { post, calls } = await service(t, () => scores(0, 0));
  const body = JSON.stringify({ text: "Cookies" });
  for (let i = 0; i < 30; i++) assert.equal((await post(body)).status, 200);
  const limited = await post(body);
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get("retry-after")) > 0);
  assert.equal((await post(body, tokens.seller)).status, 200);
  assert.equal(calls.length, 31);
});
