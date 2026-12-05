import { pathToFileURL } from "node:url";
import { createEnquiryNotificationStore } from "../../packages/seller-agent/enquiries.mjs";

const API_ORIGIN = "https://api.telegram.org";
const isRecord = value => typeof value === "object" && value !== null && !Array.isArray(value);

export function parsePrivateChatId(value) {
  if (typeof value !== "string" || !/^\d+$/.test(value)) throw new Error("invalid_configuration");
  const chatId = Number(value);
  if (!Number.isSafeInteger(chatId) || chatId <= 0) throw new Error("invalid_configuration");
  return chatId;
}

export async function drainEnquiryNotifications({
  shopId,
  dbPath,
  chatId,
  token,
  fetchImpl = fetch,
}) {
  if (typeof shopId !== "string" || typeof dbPath !== "string" ||
      !Number.isSafeInteger(chatId) || chatId <= 0 ||
      typeof token !== "string" || !/^\d+:[A-Za-z0-9_-]{20,}$/.test(token) ||
      typeof fetchImpl !== "function") throw new Error("invalid_configuration");

  const store = createEnquiryNotificationStore({ shopId, dbPath });
  try {
    let claimed = 0;
    let sent = 0;
    for (const requestId of store.claimAccepted()) {
      claimed++;
      let response;
      try {
        response = await fetchImpl(`${API_ORIGIN}/bot${token}/sendMessage`, {
          method: "POST",
          redirect: "error",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text: `A product enquiry was accepted. Reference: ${requestId}. Check the private enquiry inbox for details.`,
            link_preview_options: { is_disabled: true },
          }),
          signal: AbortSignal.timeout(35_000),
        });
        if (!response.ok) continue;
        const payload = await response.json();
        const result = payload?.result;
        if (!isRecord(payload) || payload.ok !== true || !isRecord(result) ||
            result.chat?.type !== "private" || result.chat.id !== chatId ||
            !Number.isSafeInteger(result.message_id) || result.message_id <= 0) continue;
        if (store.markSent(requestId)) sent++;
      } catch {
        // A claim is final: a timeout may mean Telegram accepted the message.
      }
    }
    return { claimed, sent, ambiguous: claimed - sent };
  } finally {
    store.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3 || process.argv[2] !== "--drain") throw new Error("invalid_configuration");
    const { WAKILKU_ENQUIRY_SHOP_ID: shopId, WAKILKU_ENQUIRY_DB: dbPath,
      TELEGRAM_SELLER_ID: chatValue, TELEGRAM_SELLER_BOT_TOKEN: token } = process.env;
    if (token === process.env.TELEGRAM_BUYER_BOT_TOKEN) throw new Error("invalid_configuration");
    const result = await drainEnquiryNotifications({
      shopId, dbPath, chatId: parsePrivateChatId(chatValue), token,
    });
    process.stdout.write(`Enquiry notifications · claimed ${result.claimed} · confirmed ${result.sent} · ambiguous ${result.ambiguous}\n`);
  } catch {
    process.stderr.write("Enquiry notification drain stopped. Check configuration or inbox availability.\n");
    process.exitCode = 1;
  }
}
