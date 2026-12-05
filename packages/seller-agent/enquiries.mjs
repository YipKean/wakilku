import { pickupInbox } from "./pickup-inbox.mjs";
import { statSync } from "node:fs";
import { resolve } from "node:path";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { readCatalogue, productDetails } from "../buyer-agent/catalogue.mjs";

const uuid = value => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const topics = ["availability", "pack_options", "pickup"];
const maxBodyBytes = 4096;

function sendJson(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBodyBytes) throw Object.assign(new Error("too_large"), { status: 413 });
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { return null; }
}

export function createEnquiryReceiver({ shopId, dbPath, catalogue, cataloguePath, pickupSecret }) {
  if (!uuid(shopId) || typeof dbPath !== "string" || !dbPath || dbPath === ":memory:" ||
      (cataloguePath && dbPath === cataloguePath)) {
    throw new TypeError("A configured shop ID and persistent database path are required");
  }
  if (cataloguePath) {
    const source = statSync(cataloguePath);
    const inbox = statSync(dbPath, { throwIfNoEntry: false });
    if (source.dev === inbox?.dev && source.ino === inbox.ino) throw new Error("Use a separate inbox file");
    catalogue = () => readCatalogue({ WAKILKU_CATALOGUE_DB: cataloguePath, WAKILKU_SHOP_ID: shopId });
  }
  if (typeof catalogue !== "function") throw new TypeError("A public catalogue reader is required");
  const db = new DatabaseSync(resolve(dbPath));
  // Allow a short concurrent writer to finish and commit the inbox entry to disk before acknowledging.
  db.exec("PRAGMA busy_timeout = 2500; PRAGMA synchronous = FULL");
  if (db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name NOT IN ('product_enquiries','enquiry_notifications','pickup_questions','pickup_prompts') LIMIT 1").get()) {
    db.close();
    throw new Error("Use a separate inbox file");
  }
  db.exec(`CREATE TABLE IF NOT EXISTS product_enquiries (
    request_id TEXT PRIMARY KEY COLLATE NOCASE, business_id TEXT NOT NULL, product_id TEXT NOT NULL,
    terms_version TEXT NOT NULL, topic TEXT NOT NULL, created_at TEXT NOT NULL
  )`);
  const find = db.prepare("SELECT request_id, business_id, product_id, terms_version, topic FROM product_enquiries WHERE request_id = ?");
  const insert = db.prepare("INSERT INTO product_enquiries VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(request_id) DO NOTHING");
  const pickups = pickupSecret === undefined ? null : pickupInbox(db, shopId, pickupSecret);
  const server = createServer(async (req, res) => {
    const health = req.url === "/telegram/pickup/health";
    const pickup = (req.url === "/telegram/pickup" || health) && pickups;
    if (req.method !== "POST" || (!pickup && req.url !== "/enquiries")) return sendJson(res, 404, { status: "not_found" });
    try {
      const host = req.headers.host;
      const { origin } = req.headers;
      if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(host) ||
          (origin && origin !== `http://${host}`) || !/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] ?? "")) {
        return sendJson(res, 403, { status: "forbidden" });
      }
      if (pickup && !pickups.authorized(req.headers.authorization)) return sendJson(res, 401, { status: "unauthorized" });
      const input = await readBody(req);
      if (pickup && health) return sendJson(res, 200, { status: "ready", business_id: shopId });
      const keys = ["type", "request_id", "business_id", "product_id", "terms_version", "topic"];
      if (pickup) keys.push("question");
      if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).length !== keys.length ||
          Object.keys(input).some(key => !keys.includes(key)) || input.type !== "product_enquiry" ||
          !uuid(input.request_id) || req.headers["idempotency-key"] !== input.request_id ||
          input.business_id !== shopId || !uuid(input.product_id) ||
          typeof input.terms_version !== "string" || !/^[a-f0-9]{64}$/.test(input.terms_version) ||
          !topics.includes(input.topic) || (pickup && (input.topic !== "pickup" || typeof input.question !== "string" ||
            !input.question.trim() || input.question.length > 500))) return sendJson(res, 400, { status: "invalid" });

      let stored = find.get(input.request_id);
      if (!stored) {
        const [product] = productDetails(await catalogue(), { product_ids: [input.product_id] });
        if (product.status !== "published" || product.business_id !== shopId || product.terms_version !== input.terms_version) {
          return sendJson(res, 409, { status: "unavailable" });
        }
        db.exec("BEGIN IMMEDIATE");
        try {
          const created = insert.run(input.request_id, shopId, input.product_id, input.terms_version, input.topic, new Date().toISOString());
          if (pickup && created.changes) pickups.add(input.request_id, product.name, input.question);
          db.exec("COMMIT");
        } catch (error) {
          db.exec("ROLLBACK");
          throw error;
        }
        stored = find.get(input.request_id);
      }
      if (stored.business_id !== shopId || stored.product_id !== input.product_id ||
          stored.terms_version !== input.terms_version || stored.topic !== input.topic) {
        return sendJson(res, 409, { status: "conflict" });
      }
      const receipt = { status: "accepted", request_id: stored.request_id, business_id: stored.business_id, product_id: stored.product_id };
      if (pickup) {
        const thread = pickups.find(stored.request_id);
        if (!thread || thread.question !== input.question) return sendJson(res, 409, { status: "conflict" });
        receipt.answer = thread.answer;
      }
      return sendJson(res, 200, receipt);
    } catch (error) {
      if (error?.status === 413) return sendJson(res, 413, { status: "too_large" });
      return sendJson(res, 503, { status: "unavailable" });
    }
  });
  return {
    pickups,
    listen(port = 0) {
      return new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, "127.0.0.1", () => {
          server.removeListener("error", reject);
          resolve(server.address());
        });
      });
    },
    close() {
      return new Promise((resolve, reject) => server.close(error => {
        db.close();
        error ? reject(error) : resolve();
      }));
    },
  };
}

export function createEnquiryNotificationStore({ shopId, dbPath }) {
  if (!uuid(shopId) || typeof dbPath !== "string" || !dbPath || dbPath === ":memory:") {
    throw new TypeError("A configured shop ID and persistent database path are required");
  }
  const db = new DatabaseSync(resolve(dbPath));
  if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='product_enquiries'").get()) {
    db.close();
    throw new Error("Open an existing enquiry inbox");
  }
  db.exec("PRAGMA busy_timeout = 5000");
  db.exec(`CREATE TABLE IF NOT EXISTS enquiry_notifications (
    request_id TEXT PRIMARY KEY COLLATE NOCASE,
    business_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('claimed', 'sent')),
    claimed_at TEXT NOT NULL,
    sent_at TEXT
  )`);
  const hasPickups = db.prepare("SELECT 1 FROM sqlite_schema WHERE name='pickup_questions' AND type='table'").get();
  const excludePickups = hasPickups ? "AND request_id NOT IN (SELECT request_id FROM pickup_questions)" : "";
  const list = db.prepare(`SELECT request_id FROM product_enquiries
    WHERE business_id = ? ${excludePickups} AND request_id NOT IN (SELECT request_id FROM enquiry_notifications) ORDER BY created_at, request_id`);
  const claim = db.prepare(`INSERT INTO enquiry_notifications (request_id, business_id, status, claimed_at)
    SELECT request_id, business_id, 'claimed', ? FROM product_enquiries
    WHERE business_id = ? AND request_id = ? ON CONFLICT(request_id) DO NOTHING RETURNING request_id`);
  const markSent = db.prepare(`UPDATE enquiry_notifications SET status = 'sent', sent_at = ?
    WHERE request_id = ? AND business_id = ? AND status = 'claimed'`);
  return {
    *claimAccepted() {
      for (const { request_id } of list.all(shopId)) {
        if (claim.get(new Date().toISOString(), shopId, request_id)) yield request_id;
      }
    },
    markSent(requestId) {
      return markSent.run(new Date().toISOString(), requestId, shopId).changes === 1;
    },
    close() { db.close(); },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { WAKILKU_ENQUIRY_SHOP_ID: shopId, WAKILKU_ENQUIRY_DB: dbPath,
    WAKILKU_CATALOGUE_DB: cataloguePath, WAKILKU_CATALOGUE_URL: url, WAKILKU_ENQUIRY_PORT: portValue = "8788" } = process.env;
  if (!shopId || !dbPath || Boolean(cataloguePath) === Boolean(url) || !/^\d+$/.test(portValue)) {
    throw new Error("Set WAKILKU_ENQUIRY_SHOP_ID, WAKILKU_ENQUIRY_DB, one of WAKILKU_CATALOGUE_DB or WAKILKU_CATALOGUE_URL, and optional WAKILKU_ENQUIRY_PORT");
  }
  process.umask(0o077);
  const catalogue = url && (await import("../buyer-agent/public-http.mjs")).publicCatalogueReader(url, shopId);
  const receiver = createEnquiryReceiver({ shopId, dbPath, cataloguePath, catalogue });
  const address = await receiver.listen(Number(portValue));
  process.stdout.write(`Enquiry receiver listening on 127.0.0.1:${address.port}\n`);
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, async () => {
    await receiver.close();
    process.exit(0);
  });
}
