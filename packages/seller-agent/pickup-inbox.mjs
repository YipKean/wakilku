import { createHash, timingSafeEqual } from "node:crypto";

const digest = value => createHash("sha256").update(value).digest();

export function pickupInbox(db, shopId, secret) {
  if (secret !== undefined && !/^[A-Za-z0-9_-]{32,128}$/.test(secret ?? "")) throw new Error("Invalid pickup service key");
  const expected = secret && digest("Bearer " + secret);
  db.exec(`CREATE TABLE IF NOT EXISTS pickup_questions (
    request_id TEXT PRIMARY KEY COLLATE NOCASE REFERENCES product_enquiries(request_id),
    shop TEXT NOT NULL, product_name TEXT NOT NULL, question TEXT NOT NULL,
    prompted INTEGER NOT NULL DEFAULT 0, answer TEXT
  );
  CREATE TABLE IF NOT EXISTS pickup_prompts (
    bot INTEGER NOT NULL, seller INTEGER NOT NULL, message INTEGER NOT NULL,
    request_id TEXT NOT NULL COLLATE NOCASE REFERENCES pickup_questions(request_id),
    PRIMARY KEY(bot, seller, message)
  )`);
  const find = db.prepare("SELECT * FROM pickup_questions WHERE request_id=? AND shop=?");
  const add = db.prepare("INSERT INTO pickup_questions(request_id,shop,product_name,question) VALUES(?,?,?,?)");
  const record = db.prepare("INSERT INTO pickup_prompts VALUES(?,?,?,?)");
  const match = db.prepare(`SELECT q.* FROM pickup_prompts p JOIN pickup_questions q USING(request_id)
    WHERE p.bot=? AND p.seller=? AND p.message=? AND q.shop=?`);
  return {
    authorized(header) { return Boolean(expected) && typeof header === "string" && timingSafeEqual(expected, digest(header)); },
    find(id) { return find.get(id, shopId); },
    add(id, name, question) { add.run(id, shopId, name, question); },
    async prompt({ bot, seller, send }, manual = false) {
      const rows = db.prepare(`SELECT * FROM pickup_questions WHERE shop=? AND answer IS NULL
        AND (prompted=0 OR ?=1) ORDER BY rowid LIMIT 5`).all(shopId, Number(manual));
      for (const row of rows) {
        if (!manual && !db.prepare("UPDATE pickup_questions SET prompted=1 WHERE request_id=? AND prompted=0 AND answer IS NULL").run(row.request_id).changes) continue;
        const text = `Pickup question about ${row.product_name}\n\n${row.question}\n\nReply to this message to send your answer to the buyer.`;
        const message = await send(seller, text, { force_reply: true, selective: true });
        if (message?.chat?.id !== seller || message.chat.type !== "private" ||
            !Number.isSafeInteger(message.message_id) || message.message_id <= 0) throw new Error("Unconfirmed pickup prompt");
        record.run(bot, seller, message.message_id, row.request_id);
        db.prepare("UPDATE pickup_questions SET prompted=1 WHERE request_id=?").run(row.request_id);
      }
      if (manual && !rows.length) await send(seller, "You have no unanswered pickup questions.");
    },
    answer(bot, seller, message, text) {
      const row = match.get(bot, seller, message, shopId);
      if (!row) return;
      if (row.answer !== null) return "You already answered this pickup question.";
      if (!text || text.length > 1000) return "Reply with 1 to 1,000 characters.";
      const saved = db.prepare("UPDATE pickup_questions SET answer=? WHERE request_id=? AND shop=? AND answer IS NULL")
        .run(text, row.request_id, shopId);
      return saved.changes ? "Answer saved for the buyer’s original Telegram chat." : "You already answered this pickup question.";
    },
  };
}
