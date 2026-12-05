import { closeSync, openSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

export function openEnquiryDatabase(dbPath) {
  if (typeof dbPath !== "string" || !dbPath || dbPath === ":memory:") {
    throw new TypeError("A persistent enquiry database path is required");
  }
  const path = resolve(dbPath);
  closeSync(openSync(path, "a", 0o600));
  const db = new DatabaseSync(path);
  try {
    db.exec("PRAGMA busy_timeout = 2500; PRAGMA synchronous = FULL");
    if (db.prepare(`SELECT 1 FROM sqlite_schema WHERE type='table'
      AND name NOT IN ('product_enquiries','enquiry_notifications','handled_enquiries','pickup_questions','pickup_prompts') LIMIT 1`).get()) {
      throw new Error("Use a separate inbox file");
    }
    db.exec(`CREATE TABLE IF NOT EXISTS product_enquiries (
      request_id TEXT PRIMARY KEY COLLATE NOCASE, business_id TEXT NOT NULL, product_id TEXT NOT NULL,
      terms_version TEXT NOT NULL, topic TEXT NOT NULL, created_at TEXT NOT NULL
    )`);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

const pageSize = 40;

export function openSellerInbox(dbPath) {
  const db = openEnquiryDatabase(dbPath);
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS handled_enquiries (
      request_id TEXT PRIMARY KEY COLLATE NOCASE REFERENCES product_enquiries(request_id),
      handled_at TEXT NOT NULL, handled_by TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS enquiries_by_shop ON product_enquiries(business_id, created_at, request_id)`);
    const scoped = `SELECT e.request_id, e.product_id, e.topic, e.created_at, h.handled_at
      FROM product_enquiries e LEFT JOIN handled_enquiries h USING(request_id)
      WHERE e.business_id = ?`;
    const order = " ORDER BY e.created_at DESC, e.request_id DESC LIMIT ?";
    const first = db.prepare(scoped + order);
    const next = db.prepare(scoped + ` AND (e.created_at, e.request_id) < (
      SELECT created_at, request_id FROM product_enquiries WHERE business_id = ? AND request_id = ?)` + order);
    const entry = db.prepare(scoped + " AND e.request_id = ?");
    const handle = db.prepare(`INSERT INTO handled_enquiries (request_id, handled_at, handled_by)
      SELECT request_id, ?, ? FROM product_enquiries WHERE business_id = ? AND request_id = ?
      ON CONFLICT(request_id) DO NOTHING`);
    return {
      list({ businessId }, before) {
        const rows = before ? next.all(businessId, businessId, before, pageSize + 1) : first.all(businessId, pageSize + 1);
        const entries = rows.slice(0, pageSize);
        return { entries, next_before: rows.length > pageSize ? entries.at(-1).request_id : null };
      },
      read({ businessId }, id) {
        return entry.get(businessId, id);
      },
      markHandled({ businessId, actorId }, id) {
        handle.run(new Date().toISOString(), actorId, businessId, id);
        return entry.get(businessId, id);
      },
      close() { db.close(); },
    };
  } catch (error) {
    db.close();
    throw error;
  }
}
