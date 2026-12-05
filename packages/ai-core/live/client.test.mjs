import test from "node:test";
import assert from "node:assert/strict";
import { LiveMockClient } from "./client.mts";
import { createMockGateway } from "../../../apps/live-gateway/mock.mts";

const id = (last) => `00000000-0000-4000-8000-${last.padStart(12, "0")}`;
const setup = (role = "seller", ticket = "ticket-a") => {
  const session = { sessionId: id("1"), ticket, role };
  const gateway = createMockGateway(session);
  return { session, gateway, client: new LiveMockClient(session.sessionId, ticket, gateway) };
};

test("text-only mock runs authenticate, ready, input, labelled output and close for every role", async () => {
  for (const [role, label] of [["onboarding", "Onboarding"], ["seller", "Seller"], ["buyer", "Buyer"]]) {
    const { client } = setup(role);
    assert.equal((await client.authenticate())[0].type, "session.ready");
    const output = await client.sendText("hello");
    assert.equal(output[0].type, "output.text");
    assert.match(output[0].payload.text, new RegExp(`\\[${label} mock\\]`));
    assert.equal((await client.close())[0].type, "session.close");
    await assert.rejects(client.sendText("after close"), /session_closed/);
  }
});

test("gateway rejects pre-auth, ticket replay, wrong session, sequence replay and unsupported frames", async () => {
  const { session, gateway } = setup();
  const frame = (type, seq, payload, sessionId = session.sessionId) =>
    ({ v: 1, type, session_id: sessionId, seq, payload });
  await assert.rejects(gateway(frame("input.text", 0, { text: "x" })), /invalid_frame/);
  await assert.rejects(gateway(frame("session.authenticate", 0, { ws_ticket: session.ticket }, id("2"))), /invalid_frame/);
  await assert.rejects(gateway(frame("session.authenticate", 0, { ws_ticket: "wrong-ticket" })), /invalid_frame/);
  await gateway(frame("session.authenticate", 0, { ws_ticket: session.ticket }));
  await assert.rejects(gateway(frame("session.authenticate", 0, { ws_ticket: session.ticket })), /invalid_frame/);
  await assert.rejects(gateway(frame("input.text", 0, { text: "x" })), /invalid_frame/);
  await assert.rejects(gateway(frame("tool.call", 1, { tool: "publish_product" })), /invalid_frame/);
  await assert.rejects(gateway(frame("ui.action", 1, { kind: "publish_product" })), /invalid_frame/);
  await assert.rejects(gateway({ ...frame("input.text", 1, { text: "x" }), extra: true }), /invalid_frame/);
  await gateway(frame("input.text", 1, { text: "x" }));
  await gateway(frame("session.close", 2, {}));
  await assert.rejects(gateway(frame("input.text", 3, { text: "x" })), /invalid_frame/);
});

test("mock returns no credentials or submitted text in errors", async () => {
  const { session, gateway } = setup();
  await assert.rejects(gateway({ v: 1, type: "session.authenticate", session_id: session.sessionId,
    seq: 0, payload: { ws_ticket: "secret-ticket", injected: "secret user text" } }), (error) => {
    assert.equal(error.message, "invalid_frame");
    assert.ok(!error.message.includes("secret"));
    return true;
  });
});

test("denied text keeps the client sequence; ready sessions and transports stay isolated", async () => {
  const first = setup();
  const secondSession = { sessionId: id("2"), ticket: "ticket-b", role: "buyer" };
  const secondGateway = createMockGateway(secondSession);
  const second = new LiveMockClient(secondSession.sessionId, secondSession.ticket, secondGateway);
  await assert.rejects(first.client.sendText("early"), /session_not_ready/);
  await first.client.authenticate();
  await second.authenticate();
  await assert.rejects(first.client.sendText(" "), /invalid_frame/);
  await assert.rejects(first.gateway({ v: 1, type: "input.text", session_id: secondSession.sessionId,
    seq: 1, payload: { text: "cross session" } }), /invalid_frame/);
  await assert.rejects(secondGateway({ v: 1, type: "ui.action", session_id: secondSession.sessionId,
    seq: 1, payload: { kind: "publish_product" } }), /invalid_frame/);
  assert.equal((await first.client.sendText("recover"))[0].type, "output.text");
  assert.equal((await second.sendText("buy"))[0].payload.text.startsWith("[Buyer mock]"), true);
});

test("client rejects responses from another session or unexpected frame", async () => {
  const sessionId = id("3");
  for (const response of [
    { v: 1, type: "session.ready", session_id: id("4"), seq: 0, payload: {} },
    { v: 1, type: "ui.action", session_id: sessionId, seq: 0, payload: {} },
  ]) {
    const client = new LiveMockClient(sessionId, "ticket", async () => [response]);
    await assert.rejects(client.authenticate(), /invalid_response/);
    await assert.rejects(client.sendText("blocked"), /session_not_ready/);
  }
});

test("client rejects malformed envelopes and ready replies", async () => {
  const sessionId = id("5");
  const valid = { v: 1, type: "session.ready", session_id: sessionId, seq: 0,
    payload: { modalities: ["text"], input_audio_format: "pcm16/16000/mono", output_audio_format: "pcm16/24000/mono" } };
  const invalidReplies = [null, {}, { ...valid, extra: true },
    { ...valid, payload: {} },
    { ...valid, payload: { ...valid.payload, modalities: ["text", "audio"] } },
    { ...valid, payload: { ...valid.payload, input_audio_format: 1 } },
    { ...valid, payload: { ...valid.payload, extra: true } }];
  for (const response of invalidReplies) {
    const client = new LiveMockClient(sessionId, "ticket", async () => [response]);
    await assert.rejects(client.authenticate(), /invalid_response/);
  }
  for (const result of [null, { frame: valid }]) {
    const client = new LiveMockClient(sessionId, "ticket", async () => result);
    await assert.rejects(client.authenticate(), /invalid_response/);
  }
});

test("client validates text and close reply payloads", async () => {
  const sessionId = id("6");
  const ready = { v: 1, type: "session.ready", session_id: sessionId, seq: 0,
    payload: { modalities: ["text"], input_audio_format: "in", output_audio_format: "out" } };
  const textReplies = [
    { text: "reply", turn_id: "turn-1", final: true, extra: true },
    { turn_id: "turn-1", final: true },
    { text: "reply", turn_id: 1, final: true },
    { text: "reply", turn_id: "turn-1", final: false },
  ];
  for (const payload of textReplies) {
    const client = new LiveMockClient(sessionId, "ticket", async (frame) => frame.type === "session.authenticate"
      ? [ready]
      : [{ v: 1, type: "output.text", session_id: sessionId, seq: 1, payload }]);
    await client.authenticate();
    await assert.rejects(client.sendText("hello"), /invalid_response/);
  }
  for (const payload of [{ reason: 3 }, { reason: "closed", extra: true }]) {
    const client = new LiveMockClient(sessionId, "ticket", async (frame) => frame.type === "session.authenticate"
      ? [ready]
      : [{ v: 1, type: "session.close", session_id: sessionId, seq: 1, payload }]);
    await client.authenticate();
    await assert.rejects(client.close(), /invalid_response/);
  }
});

test("client rejects overlapping requests without consuming the pending sequence", async () => {
  const sessionId = id("7");
  let resolveReady;
  const sent = [];
  const client = new LiveMockClient(sessionId, "ticket", (frame) => {
    sent.push(frame);
    if (frame.type === "session.authenticate") return new Promise((resolve) => { resolveReady = resolve; });
    return Promise.resolve([{ v: 1, type: "output.text", session_id: sessionId, seq: 1,
      payload: { text: "ok", turn_id: "turn-1", final: true } }]);
  });
  const pending = client.authenticate();
  await assert.rejects(client.authenticate(), /request_in_flight/);
  resolveReady([{ v: 1, type: "session.ready", session_id: sessionId, seq: 0,
    payload: { modalities: ["text"], input_audio_format: "in", output_audio_format: "out" } }]);
  await pending;
  await client.sendText("after");
  assert.deepEqual(sent.map((frame) => frame.seq), [0, 1]);
});

test("interrupt acknowledges only the current known turn and rejects its replay", async () => {
  const { client, gateway, session } = setup();
  await client.authenticate();
  const [reply] = await client.sendText("hello");
  await assert.rejects(client.sendText(" "), /invalid_frame/);
  assert.deepEqual((await client.interrupt())[0], {
    v: 1, type: "output.interrupted", session_id: session.sessionId, seq: 2,
    payload: { turn_id: reply.payload.turn_id },
  });
  await assert.rejects(client.interrupt(reply.payload.turn_id), /stale_turn/);
  await assert.rejects(gateway({ v: 1, type: "input.interrupt", session_id: session.sessionId, seq: 3,
    payload: { current_turn_id: "turn-0" } }), /invalid_frame/);
  assert.equal((await client.sendText("next"))[0].payload.turn_id, "turn-3");
});

test("disconnect drops delayed old-session output and a fresh session does not replay text", async () => {
  const oldId = id("8");
  let resolveText;
  const oldSent = [];
  const oldClient = new LiveMockClient(oldId, "old-ticket", (frame) => {
    oldSent.push(frame.type);
    if (frame.type === "session.authenticate") return Promise.resolve([{ v: 1, type: "session.ready", session_id: oldId, seq: 0,
      payload: { modalities: ["text"], input_audio_format: "in", output_audio_format: "out" } }]);
    return new Promise((resolve) => { resolveText = resolve; });
  });
  await oldClient.authenticate();
  const pending = oldClient.sendText("do not replay");
  oldClient.disconnect();

  const freshSession = { sessionId: id("9"), ticket: "fresh-ticket", role: "seller" };
  const freshGateway = createMockGateway(freshSession);
  const freshClient = new LiveMockClient(freshSession.sessionId, freshSession.ticket, freshGateway);
  await freshClient.authenticate();
  assert.equal((await freshClient.sendText("fresh text"))[0].type, "output.text");
  resolveText([{ v: 1, type: "output.text", session_id: oldId, seq: 1,
    payload: { text: "late", turn_id: "turn-0", final: true } }]);
  assert.deepEqual(await pending, []);
  assert.deepEqual(oldSent, ["session.authenticate", "input.text"]);
});
