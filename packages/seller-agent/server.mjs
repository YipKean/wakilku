import { catalogueConfig, catalogueReview } from "./catalogue-review.mjs";
import { DemoError, sellerTurn } from "./turn.mjs";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createConversation } from "./conversation.mjs";
import { createImportReview } from "./import-review.mjs";
import { createCampaign } from "../marketing/campaign.mjs";
import { createProvider } from "./openai.mjs";

const files = new Map([
  ["/", ["web/index.html", "text/html"]],
  ["/style.css", ["web/style.css", "text/css"]],
  ["/app.mjs", ["web/app.mjs", "text/javascript"]],
  ["/icon.svg", ["../../assets/brand/icon.svg", "image/svg+xml"]],
]);

function requireRevision(expected, actual) {
  if (expected !== actual) throw new DemoError(409, "This draft has changed. Check the current revision.");
}

function createSession(provider, config) {
  const catalogue = config && catalogueReview(config);
  const sessionId = crypto.randomUUID();
  const chat = createConversation();
  const campaign = createCampaign();
  let review = createImportReview();
  let offset = 0;

  async function snapshot() {
    const listing = review.view();
    const [buyer] = await review.buyer();
    return {
      sessionId,
      catalogueEnabled: Boolean(catalogue),
      provider: Boolean(provider),
      chat: chat.view(),
      import: { ...listing, revision: listing.revision + offset },
      buyerPriceSen: buyer?.price_minor ?? null,
      campaign: catalogue ? null : campaign.sync({
        published: listing.published,
        productId: listing.productId,
        productRevision: listing.productRevision,
        priceSen: listing.priceSen,
        unit: listing.unit,
        quantity: listing.quantityPerUnit,
      }),
    };
  }

  async function act(input, authorization) {
    const { action, revision, challenge } = input;
    if (!Number.isSafeInteger(revision)) throw new DemoError(400, "Missing revision.");
    if (["turn", "confirmImport", "withdraw", "review", "approveCampaign", "exportCampaign"].includes(action)) {
      const keys = ["action", "revision"];
      if (action === "turn") keys.push("text", "online", "questionId");
      if (action === "confirmImport" || action === "withdraw") keys.push("challenge");
      if (Object.keys(input).some((key) => !keys.includes(key))) {
        throw new DemoError(400, "Apply edits separately and review the new revision.");
      }
    }
    if (["turn", "replace", "reset", "review"].includes(action))
      requireRevision(revision, chat.view().revision);
    if (catalogue && ["preparePublish", "prepareWithdrawal", "confirmCatalogue"].includes(action)) {
      requireRevision(revision, chat.view().revision);
      const allowed = action === "confirmCatalogue" ? ["action", "revision", "key"] : ["action", "revision"];
      if (Object.keys(input).some(key => !allowed.includes(key))) throw new DemoError(400, "Unexpected catalogue fields.");
      const card = action === "confirmCatalogue"
        ? await catalogue.confirm(chat.view(), input.key, authorization)
        : await catalogue.prepare(chat.view(), action === "preparePublish" ? "publish" : "withdraw", authorization);
      return { ...(await snapshot()), card };
    }
    if (catalogue && ["loadCampaign", "editCampaign", "approveCampaign", "exportCampaign"].includes(action)) {
      return { ...(await snapshot()), ...await catalogue.campaign(input, authorization) };
    }
    const localRevision = revision - offset;
    switch (action) {
      case "turn":
        await sellerTurn(chat, provider, input);
        break;
      case "replace":
        chat.replace(input.options);
        break;
      case "review":
        chat.review(revision);
        break;
      case "reset":
        chat.reset();
        break;
      case "editImport":
        review.edit(input.priceSen, localRevision);
        break;
      case "rejectImport":
        review.reject(localRevision);
        break;
      case "confirmImport":
        review.confirm(localRevision, challenge);
        break;
      case "withdraw":
        review.withdraw(localRevision, challenge);
        break;
      case "restartImport":
        requireRevision(localRevision, review.view().revision);
        review.close();
        review = createImportReview();
        offset = revision + 1;
        campaign.sync({ published: false });
        break;
      case "editCampaign":
        campaign.edit(revision, { caption: input.caption, script: input.script, imageIds: input.imageIds });
        break;
      case "approveCampaign":
        campaign.approve(revision);
        break;
      case "exportCampaign":
        return { ...(await snapshot()), export: campaign.export(revision) };
      default:
        throw new DemoError(400, "Unknown action.");
    }
    return snapshot();
  }

  return { sessionId, snapshot, act, close() { review.close(); catalogue?.close(); }, busy: false, touched: Date.now() };
}

async function body(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new DemoError(413, "Please shorten the message or recording.");
    chunks.push(chunk);
  }
  if (!size) throw new DemoError(400, "Empty request.");
  return Buffer.concat(chunks);
}

export function sellerServer(provider, config = null) {
  const sessions = new Map();
  const expiry = setInterval(() => {
    for (const [id, session] of sessions) {
      if (session.busy || Date.now() - session.touched < 30 * 60_000) continue;
      session.close();
      sessions.delete(id);
    }
  }, 60_000).unref();

  async function handle(req, res) {
    const port = req.socket.localPort;
    const { host, origin } = req.headers;
    if (
      !["localhost:" + port, "127.0.0.1:" + port].includes(host) ||
      (origin && origin !== "http://" + host) ||
      ["same-site", "cross-site"].includes(req.headers["sec-fetch-site"])
    ) {
      throw new DemoError(403, "Open the local seller workspace directly.");
    }
    const path = req.url;
    if (req.method === "GET" && files.has(path)) {
      const [file, type] = files.get(path);
      const content = await readFile(new URL(file, import.meta.url));
      res.writeHead(200, { "Content-Type": type + "; charset=utf-8" }).end(content);
      return;
    }
    const state = req.method === "GET" && path === "/state";
    if (!state && !(req.method === "POST" && ["/action", "/transcribe"].includes(path))) {
      throw new DemoError(404, "Not found.");
    }
    const id = req.headers["x-session"];
    let session = sessions.get(id);
    if (state && !id) {
      if (sessions.size >= 64) throw new DemoError(429, "Too many open demos. Try again later.");
      session = createSession(provider, config);
      sessions.set(session.sessionId, session);
    }
    if (!session) throw new DemoError(401, "Session expired. Reload to start again.");
    if (session.busy) throw new DemoError(409, "Wait for the previous request.");
    session.touched = Date.now();
    session.busy = true;
    try {
      if (state) return await session.snapshot();
      const mime = req.headers["content-type"]?.split(";")[0];
      if (path === "/action") {
        if (mime !== "application/json") throw new DemoError(415, "Expected JSON.");
        return await session.act(JSON.parse(await body(req, 32768)), req.headers.authorization);
      }
      if (!provider) throw new DemoError(503, "Transcription unavailable. Type your message instead.");
      if (!["audio/webm", "audio/mp4", "audio/wav"].includes(mime))
        throw new DemoError(415, "Unsupported audio format.");
      const bytes = await body(req, 4_000_000);
      try {
        return { text: await provider.transcribe(bytes, mime) };
      } catch {
        throw new DemoError(502, "Transcription failed. Try again or type your message.");
      }
    } finally {
      session.busy = false;
    }
  }

  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    );
    res.setHeader("Content-Type", "application/json");
    try {
      const result = await handle(req, res);
      if (result) res.end(JSON.stringify(result));
    } catch (error) {
      if (error.code === "challenge_expired") {
        res
          .writeHead(409)
          .end(JSON.stringify({ error: "Confirmation expired. Review the price and unit again." }));
        return;
      }
      res.statusCode = error instanceof DemoError ? error.status : 400;
      res.end(
        JSON.stringify({
          error:
            error instanceof DemoError
              ? error.message
              : "Action rejected. Check the values and current review before trying again.",
        }),
      );
    }
  });
  server.on("close", () => {
    clearInterval(expiry);
    for (const session of sessions.values()) session.close();
  });
  return server;
}

if (import.meta.main) {
  process.umask(0o077);
  const key = process.env.OPENAI_API_KEY?.trim();
  const server = sellerServer(key ? createProvider(key) : undefined, catalogueConfig());
  server.listen(Number(process.env.PORT ?? 4312), "127.0.0.1", () => {
    console.log("WakilKu Seller http://127.0.0.1:" + server.address().port);
  });
}
