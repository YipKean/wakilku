import { createTelegramMock } from "./mock-transport.mjs";

const indirectMessageKeys = [
  "forward_origin",
  "forward_from",
  "forward_from_chat",
  "forward_sender_name",
  "forward_date",
  "is_automatic_forward",
  "external_reply",
  "via_bot",
  "sender_chat",
  "sender_business_bot",
];
const uuid = value => typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const isRecord = value => typeof value === "object" && value !== null && !Array.isArray(value);

function normalizedIdentity(botId, updateId, chat, from) {
  if (!Number.isSafeInteger(updateId) || updateId <= 0 || !isRecord(chat) || chat.type !== "private" ||
      !Number.isSafeInteger(chat.id) || chat.id <= 0 || !isRecord(from) || from.is_bot !== false ||
      !Number.isSafeInteger(from.id) || from.id !== chat.id) return null;
  return { bot_id: botId, update_id: updateId, chat_id: String(chat.id), sender_id: String(from.id), chat_type: "private" };
}

function hasIndirectSource(message) {
  return indirectMessageKeys.some(key => Object.hasOwn(message, key));
}

function normalizeTelegramUpdate(botId, update) {
  if (!isRecord(update)) return null;
  if (isRecord(update.callback_query)) {
    const query = update.callback_query;
    if (typeof query.id !== "string" || !query.id || !isRecord(query.message) ||
        !isRecord(query.message.from) || query.message.from.is_bot !== true ||
        query.message.from.id !== Number(botId) ||
        !Number.isSafeInteger(query.message.message_id) || query.message.message_id <= 0 ||
        query.message.date === 0 || hasIndirectSource(query.message)) return null;
    const normalized = normalizedIdentity(botId, update.update_id, query.message.chat, query.from);
    if (!normalized || !uuid(query.data)) return null;
    return { ...normalized, type: "callback", message_id: String(query.message.message_id), callback_id: query.data };
  }

  const message = update.message;
  if (!isRecord(message) || hasIndirectSource(message)) return null;
  const normalized = normalizedIdentity(botId, update.update_id, message.chat, message.from);
  if (!normalized) return null;
  if (isRecord(message.voice) && typeof message.voice.file_id === "string" && message.voice.file_id)
    return { ...normalized, type: "voice", voice_ref: message.voice.file_id };
  const photo = Array.isArray(message.photo) ? message.photo.at(-1) : null;
  const receiptRef = isRecord(message.document) && typeof message.document.file_id === "string"
    ? message.document.file_id
    : isRecord(photo) && typeof photo.file_id === "string" ? photo.file_id : null;
  if (receiptRef) return { ...normalized, type: "receipt", receipt_ref: receiptRef };
  if (typeof message.text === "string") return { ...normalized, type: "text", text: message.text };
  return null;
}

export function createTelegramCommerce({ botId, resolveActor, ...handlers }) {
  if (typeof botId !== "string" || !/^\d+$/.test(botId) ||
      !Number.isSafeInteger(Number(botId)) || Number(botId) <= 0 || typeof resolveActor !== "function")
    throw new TypeError("A configured bot ID and trusted actor resolver are required");
  const mock = createTelegramMock({ ...handlers, async resolveActor(ids) {
    const mapped = await resolveActor(ids);
    return typeof mapped?.actorId === "string" && mapped.actorId ? mapped : null;
  } });
  return {
    async handlePolledUpdate(update) {
      const normalized = normalizeTelegramUpdate(botId, update);
      if (!normalized)
        return { status: "rejected", reason: "invalid_private_update", acknowledged: false };
      return mock.dispatch(mock.source, normalized);
    },
  };
}
