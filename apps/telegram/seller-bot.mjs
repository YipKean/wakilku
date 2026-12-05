import { randomBytes } from "node:crypto";
import {
  createConversation,
  formatOption,
  isConfirmation,
} from "../../packages/seller-agent/conversation.mjs";
import { DemoError, sellerTurn } from "../../packages/seller-agent/turn.mjs";
import { createProvider } from "../../packages/seller-agent/openai.mjs";

const API_ORIGIN = "https://api.telegram.org";
const FILE_LIMIT = 10 * 1024 * 1024;
const REVIEW_TTL = 5 * 60 * 1000;
const EXPIRED_REVIEW = "Review expired. Send /draft for a fresh review.";
const METHODS = new Set(["getUpdates", "sendMessage", "answerCallbackQuery", "getFile"]);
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
const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

export function parseSellerId(value) {
  if (typeof value !== "string" || !/^\d+$/.test(value)) throw new Error("invalid_configuration");
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("invalid_configuration");
  return id;
}

export function createSellerBot({
  token,
  sellerId,
  fetchImpl = fetch,
  provider = null,
  now = Date.now,
  bytes = randomBytes,
}) {
  if (
    typeof token !== "string" ||
    !/^\d+:[A-Za-z0-9_-]{20,}$/.test(token) ||
    !Number.isSafeInteger(sellerId) ||
    sellerId <= 0 ||
    typeof fetchImpl !== "function"
  ) {
    throw new Error("invalid_configuration");
  }
  const chat = createConversation({
    en: "Does this look right? Tap Confirm below or use Reply on this message and send “Yes”. You can also tell me what to change.",
    ms: "Betul semua? Tekan butang di bawah atau guna Reply pada mesej ini dan balas “Ya”.",
    zh: "这些都对吗？点下面的按钮，或用 Telegram 的回复功能对这条消息说“确认”。",
  });
  const session = { chat, online: false };
  const botId = Number(token.split(":")[0]);
  let pendingReview = null;
  let offset;
  let highestUpdateId = -1;

  async function api(method, payload = {}) {
    if (!METHODS.has(method)) throw new Error("telegram_unavailable");
    try {
      const response = await fetchImpl(`${API_ORIGIN}/bot${token}/${method}`, {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(35_000),
      });
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (!isRecord(result) || result.ok !== true || !Object.hasOwn(result, "result")) throw new Error();
      return result.result;
    } catch {
      throw new Error("telegram_unavailable");
    }
  }

  function authorizedFrom(message, from) {
    return (
      isRecord(message) &&
      isRecord(message.chat) &&
      isRecord(from) &&
      message.chat.type === "private" &&
      message.chat.id === sellerId &&
      from.id === sellerId &&
      from.is_bot === false &&
      !indirectMessageKeys.some((key) => Object.hasOwn(message, key))
    );
  }

  function authorized(message) {
    return authorizedFrom(message, message?.from);
  }

  function isBotMessage(message, seller) {
    return (
      authorizedFrom(message, seller) &&
      message.from?.is_bot === true &&
      message.from.id === botId &&
      message.date !== 0
    );
  }

  function reviewDraft(message, seller) {
    const pending = pendingReview;
    if (
      !pending ||
      !isBotMessage(message, seller) ||
      pending.expiresAt <= now() ||
      pending.messageId === null ||
      pending.messageId !== message.message_id
    )
      return null;
    const state = session.chat.view();
    if (state.revision !== pending.revision || !state.ready || state.reviewed) return null;
    pendingReview = null;
    return session.chat.review(pending.revision);
  }

  async function sendText(chatId, text, keyboard) {
    if (typeof text !== "string" || text.length > 4096) throw new Error("message_too_long");
    const payload = { chat_id: chatId, text, link_preview_options: { is_disabled: true } };
    if (keyboard) payload.reply_markup = keyboard;
    return api("sendMessage", payload);
  }

  async function sendDraft(chatId, state, full = false) {
    pendingReview = null;
    if (!state.options.length) {
      const reply = state.reply || "No draft yet. Send a product name.";
      if (session.online) return sendText(chatId, reply);
      const hint = provider
        ? "Offline mode. Send /online to use OpenAI for messages, drafts and voice notes. Charges apply."
        : "Offline mode. OpenAI is not configured.";
      return sendText(chatId, `${reply}\n\n${hint}`);
    }
    if (!full && !state.ready && state.reply.length <= 4096) return sendText(chatId, state.reply);
    const lines = [`Draft revision ${state.revision}`, ...state.options.map(formatOption)];
    if (!state.ready && state.options.length > 1 && state.activeIndex !== null)
      lines.push(`Current item · ${state.activeIndex + 1}`);
    for (const line of state.reply.split("\n")) {
      if (state.ready && line === state.question) continue;
      if (line && !lines.includes(line)) lines.push(line);
    }
    if (state.ready && !state.reviewed) lines.push(state.question);
    const text = lines.join("\n");
    if (text.length > 4096)
      return sendText(chatId, "Draft is too long to review in Telegram. Reduce it or use /reset.");
    if (!state.ready || state.reviewed) return sendText(chatId, text);

    const callbackId = bytes(18).toString("base64url");
    const pending = {
      callbackId,
      revision: state.revision,
      messageId: null,
      expiresAt: now() + REVIEW_TTL,
    };
    pendingReview = pending;
    try {
      const sent = await sendText(chatId, text, {
        inline_keyboard: [[{ text: "Confirm draft (local)", callback_data: `review:${callbackId}` }]],
      });
      if (!isRecord(sent) || !Number.isSafeInteger(sent.message_id) || sent.message_id <= 0)
        throw new Error();
      pending.messageId = sent.message_id;
    } catch {
      if (pendingReview === pending) pendingReview = null;
      throw new Error("telegram_unavailable");
    }
  }

  async function onMessage(message) {
    if (!authorized(message)) return;
    const chatId = message.chat.id;
    if (typeof message.text === "string") {
      const text = message.text.trim();
      if (/^\/start(?:@\w+)?(?:\s|$)/i.test(text)) {
        return sendText(
          chatId,
          `Private seller demo. Current mode · ${session.online ? "online" : "offline"}.\nTry Matcha cookies RM28 per box of 10.\n/offline uses local examples only.\n/online sends messages, drafts and voice notes to OpenAI. Charges apply.\n/draft shows the current draft again.\n/reset clears the in-memory draft.`,
        );
      }
      if (/^\/reset(?:@\w+)?$/i.test(text)) {
        session.chat.reset();
        pendingReview = null;
        return sendText(chatId, "In-memory draft cleared. Nothing was published.");
      }
      if (/^\/draft(?:@\w+)?$/i.test(text)) {
        return sendDraft(chatId, session.chat.view(), true);
      }
      if (/^\/offline(?:@\w+)?$/i.test(text)) {
        session.online = false;
        return sendText(chatId, "Offline mode is on. Only local examples and parsing are used.");
      }
      if (/^\/online(?:@\w+)?$/i.test(text)) {
        if (!provider)
          return sendText(
            chatId,
            "Online mode is unavailable because OpenAI is not configured. Offline mode remains on.",
          );
        session.online = true;
        return sendText(
          chatId,
          "Online mode is on. Messages, drafts and voice notes go to OpenAI. Charges apply.",
        );
      }
      if (isConfirmation(text)) {
        if (!Object.hasOwn(message, "reply_to_message"))
          return sendDraft(chatId, session.chat.view(), true);
        const reviewed = reviewDraft(message.reply_to_message, message.from);
        if (!reviewed) return sendText(chatId, EXPIRED_REVIEW);
        return sendText(chatId, reviewed.reply);
      }
      pendingReview = null;
      let state;
      try {
        state = await sellerTurn(session.chat, provider, { text: message.text, online: session.online });
      } catch (error) {
        return sendText(
          chatId,
          error instanceof DemoError
            ? error.message
            : "I could not safely process that turn. Your draft is unchanged.",
        );
      }
      return sendDraft(chatId, state);
    }
    if (message.voice) {
      pendingReview = null;
      return onVoice(message, session);
    }
  }

  async function onVoice(message, session) {
    const voice = message.voice;
    if (!session.online || !provider?.transcribe)
      return sendText(
        message.chat.id,
        "Voice is available only in configured online mode. Use /online to opt in.",
      );
    if (
      !isRecord(voice) ||
      typeof voice.file_id !== "string" ||
      !voice.file_id ||
      voice.file_id.length > 256 ||
      !Number.isSafeInteger(voice.duration) ||
      voice.duration <= 0 ||
      voice.duration > 45 ||
      (voice.mime_type && voice.mime_type !== "audio/ogg") ||
      !Number.isSafeInteger(voice.file_size) ||
      voice.file_size <= 0 ||
      voice.file_size > FILE_LIMIT
    ) {
      return sendText(message.chat.id, "Voice note rejected. Send an Ogg voice note of 45 seconds or less.");
    }
    let transcript;
    try {
      const file = await api("getFile", { file_id: voice.file_id });
      if (
        !isRecord(file) ||
        !Number.isSafeInteger(file.file_size) ||
        file.file_size !== voice.file_size ||
        typeof file.file_path !== "string" ||
        !/^voice\/[A-Za-z0-9_-]+\.og[ag]$/.test(file.file_path)
      )
        throw new Error();
      const response = await fetchImpl(`${API_ORIGIN}/file/bot${token}/${file.file_path}`, {
        method: "GET",
        redirect: "error",
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new Error();
      const audio = await readBounded(response, FILE_LIMIT);
      if (audio.length !== voice.file_size) throw new Error();
      transcript = await provider.transcribe(audio, "audio/ogg");
      if (typeof transcript !== "string" || !transcript.trim() || transcript.length > 4000) throw new Error();
    } catch {
      return sendText(
        message.chat.id,
        "Voice note could not be transcribed safely. Your draft is unchanged.",
      );
    }
    const transcriptMessage = `Transcript only. This was not submitted to your draft.\n${transcript}\n\nResend it as edited text if it is correct.`;
    if (transcriptMessage.length > 4096)
      return sendText(message.chat.id, "Transcript is too long to show here. Send a shorter voice note.");
    return sendText(message.chat.id, transcriptMessage);
  }

  async function onCallback(query) {
    const message = query?.message;
    if (
      !isRecord(query) ||
      !isBotMessage(message, query.from) ||
      typeof query.id !== "string" ||
      typeof query.data !== "string"
    )
      return;
    const callbackId = query.data.match(/^review:([A-Za-z0-9_-]{24})$/)?.[1];
    const reviewed =
      callbackId && pendingReview?.callbackId === callbackId && reviewDraft(message, query.from);
    if (!reviewed) {
      return api("answerCallbackQuery", {
        callback_query_id: query.id,
        text: EXPIRED_REVIEW,
      });
    }
    await api("answerCallbackQuery", { callback_query_id: query.id, text: "Local review recorded." });
    return sendText(message.chat.id, reviewed.reply);
  }

  async function handleUpdate(update) {
    if (
      !isRecord(update) ||
      !Number.isSafeInteger(update.update_id) ||
      update.update_id < 0 ||
      update.update_id <= highestUpdateId
    )
      return;
    highestUpdateId = update.update_id;
    if (isRecord(update.message)) return onMessage(update.message);
    if (isRecord(update.callback_query)) return onCallback(update.callback_query);
  }

  async function readUpdates(timeout) {
    const payload = { limit: 100, timeout, allowed_updates: ["message", "callback_query"] };
    if (offset !== undefined) payload.offset = offset;
    const updates = await api("getUpdates", payload);
    if (
      !Array.isArray(updates) ||
      updates.some((item) => !isRecord(item) || !Number.isSafeInteger(item.update_id) || item.update_id < 0)
    )
      throw new Error("telegram_unavailable");
    return updates.sort((a, b) => a.update_id - b.update_id);
  }

  async function skipBacklog() {
    while (true) {
      const updates = await readUpdates(0);
      if (!updates.length) return;
      highestUpdateId = Math.max(highestUpdateId, ...updates.map((update) => update.update_id));
      offset = highestUpdateId + 1;
      if (updates.length < 100) return;
    }
  }

  async function start({ signal } = {}) {
    await skipBacklog();
    while (!signal?.aborted) {
      const updates = await readUpdates(30);
      if (updates.length)
        offset = Math.max(highestUpdateId, ...updates.map((update) => update.update_id)) + 1;
      for (const update of updates) await handleUpdate(update);
    }
  }

  return { start, handleUpdate };
}

async function readBounded(response, maxBytes) {
  const chunks = [];
  let total = 0;
  for await (const chunk of response.body) {
    total += chunk.length;
    if (total > maxBytes) throw new Error("file_too_large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

if (import.meta.main && process.argv.includes("--start")) {
  try {
    const sellerId = parseSellerId(process.env.TELEGRAM_SELLER_ID);
    const token = process.env.TELEGRAM_SELLER_BOT_TOKEN;
    if (token === process.env.TELEGRAM_BUYER_BOT_TOKEN) throw new Error("invalid_configuration");
    if (!token) throw new Error("invalid_configuration");
    const provider = process.env.OPENAI_API_KEY ? createProvider(process.env.OPENAI_API_KEY) : null;
    await createSellerBot({ token, sellerId, provider }).start();
  } catch {
    process.stderr.write("Seller demo bot stopped. Check configuration or Telegram availability.\n");
    process.exitCode = 1;
  }
}
