import { DatabaseSync } from "node:sqlite";

export function pickupRoute({ path, endpoint, secret, shopId, botId, api }) {
  const url = new URL(endpoint);
  if (url.protocol !== "http:" || url.hostname !== "127.0.0.1" || url.pathname !== "/telegram/pickup" ||
      url.username || url.password || url.hash || url.search || !/^[A-Za-z0-9_-]{32,128}$/.test(secret ?? "") ||
      !path || path === ":memory:" || !shopId || !Number.isSafeInteger(botId) || botId <= 0) throw new Error("Invalid local pickup route");
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS buyer_pickups (
      request TEXT PRIMARY KEY, bot INTEGER NOT NULL, shop TEXT NOT NULL, product TEXT NOT NULL,
      version TEXT NOT NULL, chat INTEGER NOT NULL, message INTEGER NOT NULL, question TEXT NOT NULL,
      label TEXT NOT NULL, answer TEXT, status TEXT NOT NULL DEFAULT 'queued', checked INTEGER NOT NULL DEFAULT 0
    )`);
  const lookup = db.prepare("SELECT * FROM buyer_pickups WHERE request=? AND shop=? AND bot=?");
  const mark = db.prepare("UPDATE buyer_pickups SET status=? WHERE request=? AND shop=? AND bot=? AND status=?");
  function queue({ id, item, chat, message, question }) {
    if (item.business_id !== shopId || !Number.isSafeInteger(chat) || chat <= 0 ||
        !Number.isSafeInteger(message) || message <= 0 || !question.trim() || question.length > 500) throw new Error("Invalid pickup request");
    db.prepare(`INSERT INTO buyer_pickups(request,bot,shop,product,version,chat,message,question,label)
      VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(request) DO NOTHING`)
      .run(id, botId, shopId, item.product_id, item.terms_version, chat, message, question, item.seller + " · " + item.name);
    const row = lookup.get(id, shopId, botId);
    if (!row || row.chat !== chat || row.message !== message || row.question !== question ||
        row.product !== item.product_id || row.version !== item.terms_version) throw new Error("Pickup reference conflict");
  }
  async function update(id) {
    const row = lookup.get(id, shopId, botId);
    if (!row || !["queued","waiting"].includes(row.status)) return row?.status;
    db.prepare("UPDATE buyer_pickups SET checked=? WHERE request=?").run(Date.now(), id);
    const response = await fetch(url, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(4000),
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + secret, "Idempotency-Key": id },
      body: JSON.stringify({ type: "product_enquiry", request_id: id, business_id: shopId,
        product_id: row.product, terms_version: row.version, topic: "pickup", question: row.question }),
    });
    if (response.status === 409) {
      mark.run("closed", id, shopId, botId, row.status);
    } else {
      if (!response.ok) throw new Error("Pickup service unavailable");
      const receipt = await response.json();
      if (receipt.status !== "accepted" || receipt.request_id !== id || receipt.business_id !== shopId ||
          receipt.product_id !== row.product || !(receipt.answer === null ||
          (typeof receipt.answer === "string" && receipt.answer.trim() && receipt.answer.length <= 1000))) throw new Error("Invalid pickup receipt");
      if (receipt.answer === null) mark.run("waiting", id, shopId, botId, "queued");
      else db.prepare("UPDATE buyer_pickups SET status='ready', answer=? WHERE request=? AND status IN ('queued','waiting')").run(receipt.answer, id);
    }
    return lookup.get(id, shopId, botId).status;
  }
  function display(row) {
    return row.label + "\nYour pickup question: " + row.question + "\n" + (row.answer ? "Seller’s answer: " + row.answer :
      row.status === "closed" ? "The shop could not accept this request. Choose the listing again." :
      row.status === "queued" ? "Waiting to reach the shop." : "Waiting for the seller’s answer.");
  }
  async function drain() {
    for (const row of db.prepare(`SELECT request FROM buyer_pickups WHERE bot=? AND shop=? AND status IN ('queued','waiting')
        ORDER BY checked, rowid LIMIT 20`).all(botId, shopId)) {
      try { await update(row.request); } catch { /* The original request stays queued for the next poll. */ }
    }
    for (const row of db.prepare("SELECT * FROM buyer_pickups WHERE bot=? AND shop=? AND status='ready' ORDER BY rowid LIMIT 20").all(botId, shopId)) {
      if (!mark.run("sending", row.request, shopId, botId, "ready").changes) continue;
      try {
        const result = await api("sendMessage", { chat_id: row.chat, text: display(row), link_preview_options: { is_disabled: true },
          reply_parameters: { message_id: row.message, allow_sending_without_reply: true } });
        if (result?.chat?.type === "private" && result.chat.id === row.chat && Number.isSafeInteger(result.message_id) && result.message_id > 0)
          mark.run("delivered", row.request, shopId, botId, "sending");
      } catch (error) {
        // On a timeout the message may already be visible. /pickups can always retrieve the saved answer.
        if (error.code === 429) mark.run("ready", row.request, shopId, botId, "sending");
      }
    }
  }
  return { shopId, queue, update, drain, close() { db.close(); },
    history(chat) {
      return db.prepare("SELECT * FROM buyer_pickups WHERE bot=? AND shop=? AND chat=? ORDER BY rowid DESC LIMIT 5")
        .all(botId, shopId, chat).map(display);
    },
  };
}
