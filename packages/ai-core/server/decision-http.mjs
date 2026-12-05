import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { createScreen, summariseDecision } from "./decisions.mts";

const sources = ["buyer", "seller", "external"];
const bodyLimit = 64 * 1024;
const digest = (token) => createHash("sha256").update(token).digest("hex");

function credentials(tokens) {
  const registered = new Map();
  for (const source of sources) {
    const token = tokens[source];
    if (token === undefined) continue;
    if (typeof token !== "string" || !/^[a-zA-Z0-9_-]{32,128}$/.test(token) || registered.has(digest(token))) {
      throw new Error("Each configured source needs a distinct 32–128 character base64url token.");
    }
    registered.set(digest(token), source);
  }
  if (!registered.size) throw new Error("Configure at least one WakilKu decision service token.");
  return registered;
}

class RequestError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function readText(req) {
  const tooLarge = () => new RequestError(413, "body_too_large", "Send at most 64 KiB of JSON.");
  if (Number(req.headers["content-length"]) > bodyLimit) throw tooLarge();
  let size = 0;
  const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > bodyLimit) throw tooLarge();
    chunks.push(chunk);
  }
  let body;
  try {
    body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    throw new RequestError(400, "invalid_json", "Send a UTF-8 JSON object.");
  }
  if (!body || typeof body !== "object" || !Object.hasOwn(body, "text") || Object.keys(body).length !== 1) {
    throw new RequestError(400, "invalid_input", "Send one field named text.");
  }
  return body.text;
}

export function createDecisionServer({ tokens, screen, audit = () => {} }) {
  const registered = credentials(tokens);
  const windows = new Map();
  return createServer({ requestTimeout: 10_000, headersTimeout: 10_000 }, async (req, res) => {
    const requestId = randomUUID();
    const meta = { request_id: requestId };
    const start = performance.now();
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Request-ID", requestId);
    try {
      if (req.url !== "/v1/decisions") throw new RequestError(404, "not_found", "Unknown endpoint.");
      if (req.method !== "POST") {
        res.setHeader("Allow", "POST");
        throw new RequestError(405, "method_not_allowed", "Use POST.");
      }
      const match = /^Bearer ([a-zA-Z0-9_-]{32,128})$/i.exec(req.headers.authorization ?? "");
      const source = match && registered.get(digest(match[1]));
      if (!source) {
        res.setHeader("WWW-Authenticate", "Bearer");
        throw new RequestError(401, "unauthorized", "A service credential is required.");
      }
      if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers["content-type"] ?? "") ||
          (req.headers["content-encoding"] ?? "identity") !== "identity") {
        throw new RequestError(415, "unsupported_media_type", "Send uncompressed UTF-8 JSON.");
      }
      const now = Date.now();
      let window = windows.get(source);
      if (!window || now >= window.until) {
        window = { count: 0, until: now + 60_000 };
        windows.set(source, window);
      }
      if (window.count >= 30) {
        res.setHeader("Retry-After", Math.ceil((window.until - now) / 1000));
        throw new RequestError(429, "rate_limited", "Try again after the current minute.");
      }
      window.count++;
      const text = await readText(req);
      const decision = summariseDecision(await screen(source, text));
      audit({ request_id: requestId, source, ...decision, latency_ms: Math.round(performance.now() - start) });
      if (decision.reason_code === "invalid_input") {
        throw new RequestError(400, "invalid_input", "Send nonblank text of up to 8,000 UTF-16 code units.");
      }
      res.end(JSON.stringify({ success: true, data: decision, meta }));
    } catch (err) {
      const error = err instanceof RequestError ? err : new RequestError(503, "unavailable", "Screening unavailable.");
      if (!req.complete) res.setHeader("Connection", "close");
      res.statusCode = error.status;
      res.end(JSON.stringify({ success: false, error: { code: error.code, message: error.message }, meta }));
    }
  });
}

if (import.meta.main) {
  const tokens = Object.fromEntries(sources.map(source => [source, process.env[`WAKILKU_DECISION_${source.toUpperCase()}_TOKEN`]]));
  const server = createDecisionServer({
    tokens,
    screen: createScreen(process.env.OPENAI_API_KEY),
    audit: record => console.log(JSON.stringify(record)),
  });
  server.listen(Number(process.env.PORT ?? 4313), "127.0.0.1", () => {
    console.log(`WakilKu Decisions listening on http://127.0.0.1:${server.address().port}`);
  });
}
