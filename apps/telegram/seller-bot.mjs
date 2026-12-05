import { readFileSync } from "node:fs";
import { catalogueConfig, catalogueReview } from "../../packages/seller-agent/catalogue-review.mjs";
import { randomBytes } from "node:crypto";
import {
  createConversation,
  formatOption,
  isConfirmation,
} from "../../packages/seller-agent/conversation.mjs";
import { DemoError, sellerTurn } from "../../packages/seller-agent/turn.mjs";
import { orderWindow, sellerOrderReader } from "./seller-orders.mjs";
import { sellerPhotos } from "./seller-photos.mjs";
import { createProvider } from "../../packages/seller-agent/openai.mjs";
import { cataloguePage, enquiryPage, sellerCommands, SELLER_MENU_KEYBOARD } from "./seller-menu.mjs";

const API_ORIGIN = "https://api.telegram.org";
const FILE_LIMIT = 10 * 1024 * 1024;
const REVIEW_TTL = 5 * 60 * 1000;
const EMPTY_DRAFT = "No draft yet. Send a product name.";
const EXPIRED_REVIEW = "Review expired. Send /draft for a fresh review.";
const draftLabels = {
  en: ["Draft revision", "Current item", "Confirm draft (local)"],
  ms: ["Draf versi", "Produk semasa", "Sahkan draf (setempat)"],
  zh: ["草稿版本", "当前商品", "确认草稿（本地）"],
};
const METHODS = new Set(["getUpdates", "sendMessage", "sendPhoto", "answerCallbackQuery", "getFile", "setMyCommands", "setChatMenuButton"]);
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

export function sellerCatalogueOptions(env = process.env, publishedCatalogueText) {
  const catalogue = env.WAKILKU_SELLER_PRODUCT_ID ? catalogueConfig(env) : null;
  const shopId = env.WAKILKU_SELLER_SHOP_ID;
  if (!shopId || typeof publishedCatalogueText !== "function") return { catalogue };
  const origin = env.WAKILKU_SELLER_ORIGIN || "http://127.0.0.1:8790";
  return { catalogue, readCatalogue: (page) => publishedCatalogueText({ origin, shopId, page }) };
}

export function createSellerBot({
  token,
  sellerId,
  catalogue = null,
  pickups = null,
  readEnquiries = null,
  readCatalogue = null,
  readOrders = null,
  authorization,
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
  let catalogueMessage;
  const botId = Number(token.split(":")[0]);
  let pendingReview = null;
  let pendingReset = null;
  let pendingMenu = null;
  let pendingSettings = null;
  let offset;
  let highestUpdateId = -1;
  const photos = sellerPhotos({ chat, botId, catalogue, authorization, api, sendText, sendDraft, now,
    nonce: () => bytes(18).toString("base64url"),
    clearReviews() { pendingReview = null; catalogueMessage = null; },
    async download(path, limit) {
      const response = await fetchImpl(`${API_ORIGIN}/file/bot${token}/${path}`, {
        method: "GET", redirect: "error", signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new Error("telegram_unavailable");
      return readBounded(response, limit);
    },
  });

  async function api(method, payload = {}) {
    if (!METHODS.has(method)) throw new Error("telegram_unavailable");
    try {
      const response = await fetchImpl(`${API_ORIGIN}/bot${token}/${method}`, {
        method: "POST",
        redirect: "error",
        headers: payload instanceof FormData ? undefined : { "Content-Type": "application/json" },
        body: payload instanceof FormData ? payload : JSON.stringify(payload),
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

  async function sendCatalogueCover(chatId, jpeg) {
    if (!Buffer.isBuffer(jpeg) || !jpeg.length || jpeg.length > 8 * 1024 * 1024) throw new Error("invalid_cover");
    const form = new FormData();
    form.set("chat_id", String(chatId));
    form.set("caption", "Catalogue cover for the listing below");
    form.set("photo", new Blob([jpeg], { type: "image/jpeg" }), "cover.jpg");
    const sent = await api("sendPhoto", form);
    if (!Number.isSafeInteger(sent?.message_id) || sent.message_id <= 0) throw new Error("preview_unavailable");
  }

  async function sendMenu(chatId) {
    pendingMenu = { nonce: bytes(18).toString("base64url"), expiresAt: now() + REVIEW_TTL, messageId: null };
    const pending = pendingMenu;
    const keyboard = structuredClone(SELLER_MENU_KEYBOARD);
    for (const row of keyboard.inline_keyboard) for (const button of row)
      button.callback_data += `:${pending.nonce}`;
    const sent = await sendText(chatId, `Seller menu · ${session.online ? "online" : "offline"}\nSend a product name to start a draft. You can attach one cover photo per item.`, keyboard);
    if (Number.isSafeInteger(sent?.message_id)) pending.messageId = sent.message_id;
  }

  async function requestReset(chatId) {
    const state = chat.view();
    pendingReset = {
      nonce: bytes(18).toString("base64url"), revision: state.revision,
      questionId: state.questionId, expiresAt: now() + REVIEW_TTL, messageId: null,
    };
    const pending = pendingReset;
    const sent = await sendText(chatId, `Clear draft revision ${state.revision} and its pending review? Tap Clear draft or type /reset confirm. Published listings stay as they are.`, {
      inline_keyboard: [[
        { text: "Clear draft", callback_data: `reset:clear:${pending.nonce}` },
        { text: "Keep draft", callback_data: `reset:keep:${pending.nonce}` },
      ]],
    });
    if (Number.isSafeInteger(sent?.message_id)) pending.messageId = sent.message_id;
  }

  function resetIsCurrent(pending, state) {
    return pending && pending.expiresAt > now() &&
      state.revision === pending.revision && state.questionId === pending.questionId;
  }

  function clearDraft() {
    chat.reset();
    photos.reset();
    lastDraftMessage = null;
    pendingReset = null;
    pendingReview = null;
    catalogueMessage = null;
    pendingSettings = null;
  }

  async function showCatalogue(chatId, page) {
    if (typeof readCatalogue !== "function") return sendText(chatId, "Published catalogue is unavailable: shop read configuration is not set.");
    try {
      const text = await readCatalogue(page);
      return sendText(chatId, typeof text === "string" && text ? text : "No published listings are available.");
    } catch {
      return sendText(chatId, "Published catalogue could not be loaded right now.");
    }
  }

  async function sendOrderSummary() {
    if (!readOrders)
      return sendText(sellerId, "Buyer orders are unavailable. This shop has no connected order source.");
    let summary;
    try { summary = await readOrders(orderWindow(now())); }
    catch {
      return sendText(sellerId, "Could not load buyer orders. Try /orders again later.");
    }
    return sendText(sellerId, summary);
  }

  let lastDraftMessage = null;
  async function sendDraft(chatId, state, full = false) {
    lastDraftMessage = null;
    const show = async (text, keyboard) => {
      const sent = await sendText(chatId, text, keyboard);
      if (Number.isSafeInteger(sent?.message_id)) lastDraftMessage = sent.message_id;
      return sent;
    };
    pendingReview = null;
    if (!state.options.length) {
      const reply = full ? EMPTY_DRAFT : state.reply || EMPTY_DRAFT;
      if (session.online) return sendText(chatId, reply);
      const hint = provider
        ? "Offline mode. Send /online to use OpenAI for messages, drafts and voice notes. Charges apply."
        : "Offline mode. OpenAI is not configured.";
      return sendText(chatId, `${reply}\n\n${hint}`);
    }
    if (full || (state.ready && !state.pendingEdit)) {
      try { await photos.previews(chatId, state); }
      catch { return sendText(chatId, "Photo preview unavailable. Use /draft to retry before confirming."); }
    }
    if (!full && (!state.ready || state.pendingEdit) && state.reply.length <= 4096) return show(state.reply);
    const [revisionLabel, itemLabel, confirmLabel] = draftLabels[state.language] ?? draftLabels.en;
    const lines = [`${revisionLabel} ${state.revision}`,
      ...state.options.map((option, i) => formatOption(option, i, state.language))];
    if (!state.ready && state.options.length > 1 && state.activeIndex !== null)
      lines.push(`${itemLabel} · ${state.activeIndex + 1}`);
    for (const line of state.reply.split("\n")) {
      if (state.ready && line === state.question) continue;
      if (line && !lines.includes(line)) lines.push(line);
    }
    if (state.ready && (!state.reviewed || state.pendingEdit)) lines.push(state.question);
    const text = lines.join("\n");
    if (text.length > 4096)
      return sendText(chatId, "Draft is too long to review in Telegram. Reduce it or use /reset.");
    if (!state.ready || state.reviewed || state.pendingEdit) return show(text);

    const callbackId = bytes(18).toString("base64url");
    const pending = {
      callbackId,
      revision: state.revision,
      messageId: null,
      expiresAt: now() + REVIEW_TTL,
    };
    pendingReview = pending;
    try {
      const sent = await show(text, {
        inline_keyboard: [[{ text: confirmLabel, callback_data: `review:${callbackId}` }]],
      });
      if (!isRecord(sent) || !Number.isSafeInteger(sent.message_id) || sent.message_id <= 0)
        throw new Error();
      pending.messageId = sent.message_id;
    } catch {
      if (pendingReview === pending) pendingReview = null;
      throw new Error("telegram_unavailable");
    }
  }

  const pickupRecipient = { bot: botId, seller: sellerId, send: sendText };
  async function handlePickupAnswer(message) {
    const prompt = message?.reply_to_message;
    if (!pickups || !authorized(message) || !isBotMessage(prompt, message.from) || typeof message.text !== "string") return false;
    const result = pickups.answer(botId, sellerId, prompt.message_id, message.text.trim());
    if (!result) return false;
    await sendText(sellerId, result);
    return true;
  }

  async function onMessage(message, updateId) {
    if (!authorized(message)) return;
    const chatId = message.chat.id;
    if (await handlePickupAnswer(message)) return;
    if (pickups && /^\/pickups(?:@\w+)?$/i.test(message.text?.trim() ?? "")) return pickups.prompt(pickupRecipient, true);
    if (message.photo || message.document || message.media_group_id) {
      if (Object.hasOwn(message, "reply_to_message") &&
          (!isBotMessage(message.reply_to_message, message.from) || message.reply_to_message.message_id !== lastDraftMessage))
        return sendText(chatId, "Use /draft and send the photo against the current draft.");
      return photos.receive(message, updateId);
    }
    if (typeof message.text === "string") {
      const text = message.text.trim();
      if (/^\/removephoto(?:@\w+)?$/i.test(text)) return photos.remove(chatId);
      const catalogueAction = /^\/(publish|withdraw)(?:@\w+)?$/i.exec(text)?.[1].toLowerCase();
      if (catalogueAction) {
        if (!catalogue) return sendText(chatId, "Publishing and withdrawal require a connected seller catalogue. Your chat draft is unchanged.");
        catalogueMessage = null;
        try {
          const state = chat.view();
          const publishing = catalogueAction === "publish";
          const card = await catalogue.prepare(state, catalogueAction, authorization, { previewCover: publishing, matchChatProduct: true });
          if (card.text.length > 4096) return sendText(chatId, "Review this listing in the seller workspace.");
          if (publishing && (card.coverJpeg != null || state.options.some(o => o.coverPhoto?.assetId && !o.coverPhoto.removed))) {
            try { await sendCatalogueCover(chatId, card.coverJpeg); }
            catch { return sendText(chatId, "Could not preview the catalogue cover. Send /publish to try again. Nothing was published."); }
          }
          const sent = await sendText(chatId, card.text, {
            inline_keyboard: [[{ text: card.action === "publish" ? "Publish this listing" : "Withdraw this listing",
              callback_data: "catalogue:" + card.key }]],
          });
          if (!Number.isSafeInteger(sent?.message_id) || sent.message_id <= 0) throw new Error();
          catalogueMessage = { id: sent.message_id, key: card.key, expiresAt: now() + REVIEW_TTL };
        } catch (error) {
          await sendText(chatId, error instanceof DemoError ? error.message : "Could not verify catalogue review.");
        }
        return;
      }
      if (/^\/(?:start|menu)(?:@\w+)?(?:\s|$)/i.test(text)) return sendMenu(chatId);
      if (/^\/orders(?:@\w+)?$/i.test(text)) return sendOrderSummary();
      if (/^\/orders(?:@\w+)?\s/i.test(text)) return sendText(chatId, "Use /orders to see buyer orders placed in the past 24 hours.");
      if (/^\/(?:reset|clear)(?:@\w+)?(?:\s+session)?$|^clear session$/i.test(text)) return requestReset(chatId);
      if (/^\/(?:reset|clear)(?:@\w+)?\s+confirm$/i.test(text)) {
        const state = chat.view();
        if (!resetIsCurrent(pendingReset, state)) return sendText(chatId, "Send /reset for a fresh confirmation.");
        clearDraft();
        return sendText(chatId, `Draft revision ${state.revision} cleared. ${EMPTY_DRAFT}`);
      }
      if (/^\/enquiries(?:@\w+)?(?:\s|$)/i.test(text)) {
        if (!readEnquiries) return sendText(chatId, "This shop’s enquiry inbox is offline.");
        const match = /^\/enquiries(?:@\w+)?(?:\s+([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}))?$/i.exec(text);
        if (!match) return sendText(chatId, "Use /enquiries or copy the next-page command from the inbox.");
        let reply;
        try { reply = enquiryPage(readEnquiries(match[1])); }
        catch { reply = "Could not read the enquiry inbox. Try /enquiries again."; }
        return sendText(chatId, reply);
      }
      if (/^\/catalogue(?:@\w+)?(?:\s|$)/i.test(text)) {
        const page = cataloguePage(text);
        if (page === null) return sendText(chatId, "Use /catalogue or /catalogue followed by a positive page number.");
        return showCatalogue(chatId, page);
      }
      if (/^\/draft(?:@\w+)?$/i.test(text)) {
        return sendDraft(chatId, session.chat.view(), true);
      }
      if (/^\/offline(?:@\w+)?$/i.test(text)) {
        session.online = false;
        pendingSettings = null;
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
      if (text.startsWith("/")) return sendText(chatId, "Unknown command. Use /menu to see seller actions.");
      const pendingEdit = session.chat.view().pendingEdit;
      if (isConfirmation(text) && !pendingEdit) {
        if (!Object.hasOwn(message, "reply_to_message"))
          return sendDraft(chatId, session.chat.view(), true);
        const reviewed = reviewDraft(message.reply_to_message, message.from);
        if (!reviewed) return sendText(chatId, EXPIRED_REVIEW);
        return sendText(chatId, reviewed.reply);
      }
      if ((pendingEdit && lastDraftMessage === null) ||
          (Object.hasOwn(message, "reply_to_message") &&
           (!isBotMessage(message.reply_to_message, message.from) || lastDraftMessage === null ||
            message.reply_to_message.message_id !== lastDraftMessage)))
        return sendText(chatId, "Please use /draft and reply to the latest draft or question.");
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
    if (query.data.startsWith("photo:")) return photos.callback(query);
    const menuMatch = query.data.match(/^menu:(draft|catalogue|reset|settings):([A-Za-z0-9_-]{24})$/);
    if (menuMatch) {
      const pending = pendingMenu;
      if (!pending || pending.expiresAt <= now() || pending.messageId !== message.message_id || pending.nonce !== menuMatch[2])
        return api("answerCallbackQuery", { callback_query_id: query.id, text: "Menu expired. Use /menu again." });
      await api("answerCallbackQuery", { callback_query_id: query.id });
      if (menuMatch[1] === "draft") return sendDraft(message.chat.id, chat.view(), true);
      if (menuMatch[1] === "catalogue") return showCatalogue(message.chat.id, 1);
      pendingMenu = null;
      if (menuMatch[1] === "reset") return requestReset(message.chat.id);
      pendingSettings = { nonce: bytes(18).toString("base64url"), expiresAt: now() + REVIEW_TTL, messageId: null, action: session.online ? "disable" : "enable" };
      const settings = pendingSettings;
      const text = `Current mode · ${session.online ? "online" : "offline"}. AI mode sends seller messages, draft text and voice-note audio to OpenAI for processing. API charges may apply.${provider ? "" : " OpenAI is not configured, so online mode is unavailable."}`;
      const keyboard = provider ? { inline_keyboard: [[{ text: session.online ? "Disable AI" : "Enable online mode", callback_data: `settings:${settings.action}:${settings.nonce}` }]] } : undefined;
      const sent = await sendText(message.chat.id, text, keyboard);
      if (Number.isSafeInteger(sent?.message_id)) settings.messageId = sent.message_id;
      return;
    }
    const resetMatch = query.data.match(/^reset:(clear|keep):([A-Za-z0-9_-]{24})$/);
    if (resetMatch) {
      const pending = pendingReset;
      const state = chat.view();
      if (!resetIsCurrent(pending, state) || pending.messageId !== message.message_id || pending.nonce !== resetMatch[2])
        return api("answerCallbackQuery", { callback_query_id: query.id, text: "Reset request expired. Use /reset again." });
      pendingReset = null;
      const clear = resetMatch[1] === "clear";
      if (clear) clearDraft();
      try { await api("answerCallbackQuery", { callback_query_id: query.id }); }
      catch { console.warn("Telegram did not acknowledge the reset button. Sending the result in chat."); }
      return sendText(message.chat.id, clear
        ? `Draft revision ${state.revision} cleared. ${EMPTY_DRAFT}`
        : "Draft kept.");
    }
    const settingsMatch = query.data.match(/^settings:(enable|disable):([A-Za-z0-9_-]{24})$/);
    if (settingsMatch) {
      const pending = pendingSettings;
      if (!pending || pending.expiresAt <= now() || pending.messageId !== message.message_id || pending.nonce !== settingsMatch[2] || pending.action !== settingsMatch[1])
        return api("answerCallbackQuery", { callback_query_id: query.id, text: "Settings request expired. Use /menu again." });
      pendingSettings = null;
      await api("answerCallbackQuery", { callback_query_id: query.id });
      if (!provider) return sendText(message.chat.id, "Online mode is unavailable because OpenAI is not configured. Offline mode remains on.");
      session.online = settingsMatch[1] === "enable";
      return sendText(message.chat.id, session.online
        ? "Online mode is on. Messages, drafts and voice-note audio go to OpenAI. Charges apply."
        : "Offline mode is on. New messages stay in local processing.");
    }
    if (catalogue && query.data.startsWith("catalogue:")) {
      const pending = catalogueMessage;
      if (!pending || pending.expiresAt <= now() || pending.id !== message.message_id ||
          query.data !== "catalogue:" + pending.key)
        return api("answerCallbackQuery", { callback_query_id: query.id, text: "Review the catalogue change again." });
      await api("answerCallbackQuery", { callback_query_id: query.id, text: "Checking with the catalogue…" });
      let result;
      try {
        result = await catalogue.confirm(chat.view(), pending.key, authorization);
      } catch (error) {
        return sendText(message.chat.id, error instanceof DemoError ? error.message : "Catalogue result unknown. Check the seller workspace.");
      }
      return sendText(message.chat.id, result.text);
    }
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
    if (isRecord(update.message)) return onMessage(update.message, update.update_id);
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
      // Only pickup replies bound to an issued private prompt survive a restart.
      for (const update of updates) await handlePickupAnswer(update.message);
      highestUpdateId = Math.max(highestUpdateId, ...updates.map((update) => update.update_id));
      offset = highestUpdateId + 1;
      if (updates.length < 100) return;
    }
  }

  async function start({ signal } = {}) {
    await api("setMyCommands", {
      commands: [
        ...sellerCommands(Boolean(catalogue)),
        ...(pickups ? [{ command: "pickups", description: "Show unanswered pickup questions" }] : []),
        ...(readEnquiries ? [{ command: "enquiries", description: "Read buyer enquiries for this shop" }] : []),
      ],
      scope: { type: "chat", chat_id: sellerId },
    });
    await api("setChatMenuButton", { chat_id: sellerId, menu_button: { type: "commands" } });
    await skipBacklog();
    console.info("Telegram seller bot ready for new private updates.");
    while (!signal?.aborted) {
      if (pickups) {
        try { await pickups.prompt(pickupRecipient); }
        catch { console.warn("Pickup prompt delivery is unconfirmed. Use /pickups in the seller chat."); }
      }
      const updates = await readUpdates(pickups ? 5 : 30);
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

export async function runSeller() {
  let inbox, pickupDb;
  try {
    const sellerId = parseSellerId(process.env.TELEGRAM_SELLER_ID);
    const token = process.env.TELEGRAM_SELLER_BOT_TOKEN;
    if (token === process.env.TELEGRAM_BUYER_BOT_TOKEN) throw new Error("invalid_configuration");
    if (!token) throw new Error("invalid_configuration");
    const provider = process.env.OPENAI_API_KEY ? createProvider(process.env.OPENAI_API_KEY) : null;
    const { publishedCatalogueText } = process.env.WAKILKU_SELLER_SHOP_ID
      ? await import("./seller-catalogue.mjs")
      : {};
    const options = sellerCatalogueOptions(process.env, publishedCatalogueText);
    const authorization = options.catalogue && /^header = "Authorization: (Bearer [a-f0-9]{64})"$/.exec(
      readFileSync(process.env.WAKILKU_SELLER_SESSION_FILE, "utf8").trim())?.[1];
    if (options.catalogue && !authorization) throw new Error("invalid_configuration");
    const inboxPath = process.env.WAKILKU_ENQUIRY_DB || process.env.WAKILKU_PICKUP_INBOX;
    const shopId = process.env.WAKILKU_ENQUIRY_SHOP_ID;
    if (inboxPath) {
      if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(shopId ?? "") ||
          (process.env.WAKILKU_SELLER_SHOP_ID && shopId !== process.env.WAKILKU_SELLER_SHOP_ID)) throw new Error("invalid_configuration");
      const { openSellerInbox } = await import("../../packages/seller-agent/enquiry-inbox.mjs");
      inbox = openSellerInbox(inboxPath);
    }
    let pickups;
    if (process.env.WAKILKU_PICKUP_INBOX) {
      const { DatabaseSync } = await import("node:sqlite");
      const { pickupInbox } = await import("../../packages/seller-agent/pickup-inbox.mjs");
      pickupDb = new DatabaseSync(process.env.WAKILKU_PICKUP_INBOX);
      if (!pickupDb.prepare("SELECT 1 FROM sqlite_schema WHERE name='pickup_questions' AND type='table'").get()) throw new Error("Start pickup receiver first");
      pickupDb.exec("PRAGMA busy_timeout=3000");
      pickups = pickupInbox(pickupDb, shopId);
    }
    const readEnquiries = inbox && (before => inbox.list({ businessId: shopId }, before));
    await createSellerBot({ token, sellerId, provider, pickups, readEnquiries, readOrders: sellerOrderReader(process.env), catalogue: options.catalogue && catalogueReview(options.catalogue), authorization, readCatalogue: options.readCatalogue }).start();
  } catch {
    process.stderr.write("WakilKu seller bot stopped. Check configuration or Telegram availability.\n");
    process.exitCode = 1;
  } finally {
    inbox?.close();
    pickupDb?.close();
  }
}

if (import.meta.main && process.argv.includes("--start")) await runSeller();
