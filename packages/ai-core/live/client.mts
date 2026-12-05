export type LiveRole = "onboarding" | "seller" | "buyer";

export type LiveFrame = {
  v: 1;
  type: string;
  session_id: string;
  seq: number;
  payload: Record<string, unknown>;
};

export type LiveTransport = (frame: LiveFrame) => Promise<LiveFrame[]>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const hasOnly = (value: Record<string, unknown>, keys: string[]): boolean =>
  Object.keys(value).every((key) => keys.includes(key));

function isReply(value: unknown, sessionId: string, seq: number, type: string): boolean {
  if (!isRecord(value) || !hasOnly(value, ["v", "type", "session_id", "seq", "payload"]) ||
      value.v !== 1 || value.type !== type || value.session_id !== sessionId || value.seq !== seq ||
      !isRecord(value.payload)) return false;

  const payload = value.payload;
  if (type === "session.ready") {
    return hasOnly(payload, ["modalities", "input_audio_format", "output_audio_format"]) &&
      Array.isArray(payload.modalities) && payload.modalities.length === 1 && payload.modalities[0] === "text" &&
      typeof payload.input_audio_format === "string" && typeof payload.output_audio_format === "string";
  }
  if (type === "output.text") {
    return hasOnly(payload, ["text", "turn_id", "final"]) && typeof payload.text === "string" &&
      typeof payload.turn_id === "string" && payload.final === true;
  }
  if (type === "output.interrupted") {
    return hasOnly(payload, ["turn_id"]) && typeof payload.turn_id === "string";
  }
  if (type === "session.close") {
    return hasOnly(payload, ["reason"]) && (!Object.hasOwn(payload, "reason") || typeof payload.reason === "string");
  }
  return false;
}

export class LiveMockClient {
  private clientSeq = 0;
  private serverSeq = 0;
  private closed = false;
  private readonly sessionId: string;
  private readonly ticket: string;
  private readonly transport: LiveTransport;
  private ready = false;
  private sending = false;
  private currentTurnId: string | null = null;

  constructor(
    sessionId: string,
    ticket: string,
    transport: LiveTransport,
  ) {
    this.sessionId = sessionId;
    this.ticket = ticket;
    this.transport = transport;
  }

  async authenticate(): Promise<LiveFrame[]> {
    if (this.ready) throw new Error("session_ready");
    return this.send("session.authenticate", { ws_ticket: this.ticket });
  }

  async sendText(text: string): Promise<LiveFrame[]> {
    if (!this.ready) throw new Error("session_not_ready");
    return this.send("input.text", { text });
  }

  async interrupt(turnId = this.currentTurnId): Promise<LiveFrame[]> {
    if (!this.ready) throw new Error("session_not_ready");
    if (!turnId || turnId !== this.currentTurnId) throw new Error("stale_turn");
    return this.send("input.interrupt", { current_turn_id: turnId });
  }

  async close(): Promise<LiveFrame[]> {
    if (!this.ready) throw new Error("session_not_ready");
    return this.send("session.close", {});
  }

  disconnect(): void {
    this.closed = true;
    this.ready = false;
    this.currentTurnId = null;
  }

  private async send(type: "session.authenticate" | "input.text" | "input.interrupt" | "session.close", payload: Record<string, unknown>): Promise<LiveFrame[]> {
    if (this.closed) throw new Error("session_closed");
    if (this.sending) throw new Error("request_in_flight");
    this.sending = true;
    try {
      const frames = await this.transport({
        v: 1,
        type,
        session_id: this.sessionId,
        seq: this.clientSeq,
        payload,
      });
      if (this.closed) return [];
      const responseTypes: Record<typeof type, string> = {
        "session.authenticate": "session.ready",
        "input.text": "output.text",
        "input.interrupt": "output.interrupted",
        "session.close": "session.close",
      };
      if (!Array.isArray(frames) || frames.length !== 1 ||
          !isReply(frames[0], this.sessionId, this.serverSeq, responseTypes[type])) {
        throw new Error("invalid_response");
      }
      if (type === "input.interrupt" && frames[0].payload.turn_id !== payload.current_turn_id) throw new Error("invalid_response");
      if (type === "session.authenticate") {
        this.ready = true;
      }
      if (type === "input.text") this.currentTurnId = frames[0].payload.turn_id as string;
      if (type === "input.interrupt") this.currentTurnId = null;
      this.clientSeq++;
      this.serverSeq++;
      if (type === "session.close") this.closed = true;
      return frames;
    } finally {
      this.sending = false;
    }
  }
}
