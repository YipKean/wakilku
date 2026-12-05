import type { LiveFrame, LiveRole, LiveTransport } from "../../packages/ai-core/live/client.mts";

export type MockSession = { sessionId: string; ticket: string; role: LiveRole };
export type MockBridge = {
  screenFinalText: (role: Exclude<LiveRole, "onboarding">, text: string) => Promise<{ route: string }>;
  handlers: Partial<Record<LiveRole, (text: string, signal: AbortSignal) => Promise<string>>>;
};

type SessionState = {
  role: LiveRole;
  authenticated: boolean;
  closed: boolean;
  clientSeq: number;
  serverSeq: number;
  currentTurnId: string | null;
  active?: AbortController;
};

const roles: Record<LiveRole, { label: string; context: string }> = {
  onboarding: { label: "Onboarding", context: "synthetic new seller shop" },
  seller: { label: "Seller", context: "Ah Bakes mock catalogue" },
  buyer: { label: "Buyer", context: "Matcha cookies, RM28 per box of 10" },
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail = (): never => { throw new Error("invalid_frame"); };
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const hasOnly = (value: Record<string, unknown>, allowed: string[]): boolean =>
  Object.keys(value).every((key) => allowed.includes(key));

export function createMockGateway(session: MockSession, bridge?: MockBridge): LiveTransport {
  if (typeof session.sessionId !== "string" || !uuid.test(session.sessionId) ||
      typeof session.ticket !== "string" || !session.ticket.trim() || typeof session.role !== "string" ||
      !Object.hasOwn(roles, session.role)) {
    throw new Error("invalid_session");
  }
  const boundSession = { ...session };
  if (bridge && typeof bridge.screenFinalText !== "function") throw new Error("invalid_bridge");
  const state: SessionState = { role: boundSession.role, authenticated: false, closed: false, clientSeq: 0, serverSeq: 0, currentTurnId: null };
  const transport: LiveTransport = async (frame) => {
    if (!isFrame(frame) || frame.session_id !== boundSession.sessionId) return fail();
    if (state.closed) return fail();
    if (!state.authenticated) return authenticate(frame, boundSession, state);
    if (state.closed || frame.seq !== state.clientSeq) return fail();
    if (frame.type === "input.text") {
      if (state.active || !hasOnly(frame.payload, ["text"]) || typeof frame.payload.text !== "string" ||
          !frame.payload.text.trim() || frame.payload.text.length > 4000) return fail();
      state.clientSeq++;
      const turnId = `turn-${frame.seq}`;
      state.currentTurnId = turnId;
      if (bridge) {
        if (!bridge.handlers[state.role]) return safeFallback(frame.session_id, state, turnId);
        state.active = new AbortController();
        return runBridge(frame.session_id, state, bridge, turnId, frame.payload.text);
      }
      return [serverFrame(frame.session_id, state, "output.text", {
        text: `[${roles[state.role].label} mock] ${roles[state.role].context} is ready.`,
        turn_id: turnId,
        final: true,
      })];
    }
    if (frame.type === "input.interrupt") {
      if (!hasOnly(frame.payload, ["current_turn_id"]) || typeof frame.payload.current_turn_id !== "string"
        || frame.payload.current_turn_id !== state.currentTurnId) return fail();
      state.clientSeq++;
      const turnId = state.currentTurnId;
      state.active?.abort();
      state.active = undefined;
      state.currentTurnId = null;
      return [serverFrame(frame.session_id, state, "output.interrupted", { turn_id: turnId })];
    }
    if (frame.type !== "session.close" || !hasOnly(frame.payload, ["reason"])) return fail();
    if (frame.payload.reason !== undefined && typeof frame.payload.reason !== "string") return fail();
    state.clientSeq++;
    transport.disconnect!();
    return [serverFrame(frame.session_id, state, "session.close", {})];
  };
  transport.disconnect = () => {
    state.closed = true;
    state.active?.abort();
  };
  return transport;
}

async function runBridge(sessionId: string, state: SessionState, bridge: MockBridge, turnId: string, text: string): Promise<LiveFrame[]> {
  const role = state.role === "onboarding" ? "seller" : state.role;
  try {
    const decision = await bridge.screenFinalText(role, text);
    if (decision.route !== "continue_untrusted") return safeFallback(sessionId, state, turnId);
    if (state.currentTurnId !== turnId || state.closed) return [];
    const output = await bridge.handlers[state.role]!(text, state.active!.signal);
    if (state.currentTurnId !== turnId || state.closed) return [];
    if (typeof output !== "string" || !output.trim()) return safeFallback(sessionId, state, turnId);
    return [serverFrame(sessionId, state, "output.text", { text: output, turn_id: turnId, final: true })];
  } catch {
    return safeFallback(sessionId, state, turnId);
  } finally {
    if (state.currentTurnId === turnId) state.active = undefined;
  }
}

function safeFallback(sessionId: string, state: SessionState, turnId: string): LiveFrame[] {
  if (state.currentTurnId !== turnId || state.closed) return [];
  return [serverFrame(sessionId, state, "output.text", {
    text: "I couldn't safely process that. Please try again in text chat.", turn_id: turnId, final: true,
  })];
}

function authenticate(
  frame: LiveFrame,
  session: MockSession,
  state: SessionState,
): LiveFrame[] {
  if (frame.type !== "session.authenticate" || frame.seq !== 0 ||
      !hasOnly(frame.payload, ["ws_ticket"]) || typeof frame.payload.ws_ticket !== "string") return fail();
  if (frame.payload.ws_ticket !== session.ticket) return fail();
  state.authenticated = true;
  state.clientSeq = 1;
  return [serverFrame(frame.session_id, state, "session.ready", {
    modalities: ["text"],
    input_audio_format: "pcm16/16000/mono",
    output_audio_format: "pcm16/24000/mono",
  })];
}

function serverFrame(
  sessionId: string,
  state: SessionState,
  type: string,
  payload: Record<string, unknown>,
): LiveFrame {
  return { v: 1, type, session_id: sessionId, seq: state.serverSeq++, payload };
}

function isFrame(value: unknown): value is LiveFrame {
  return record(value) && hasOnly(value, ["v", "type", "session_id", "seq", "payload"]) &&
    value.v === 1 && typeof value.type === "string" && typeof value.session_id === "string" && uuid.test(value.session_id) &&
    Number.isSafeInteger(value.seq) && Number(value.seq) >= 0 && record(value.payload);
}
