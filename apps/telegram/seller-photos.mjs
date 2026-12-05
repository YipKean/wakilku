import { createHash } from "node:crypto";

const LIMIT = 8 * 1024 * 1024;
const PIXELS = 25_000_000;

// Keep retries stable across processes without persisting Telegram identifiers in the catalogue.
function uploadKey(botId, updateId) {
  const buf = createHash("sha256").update(`wakilku:telegram:photo:${botId}:${updateId}`).digest();
  buf[6] = (buf[6] & 15) | 0x80;
  buf[8] = (buf[8] & 63) | 0x80;
  const hex = buf.subarray(0, 16).toString("hex");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

function rendition(sizes) {
  if (!Array.isArray(sizes)) return null;
  const fits = sizes.filter(p => typeof p?.file_id === "string" && /^[\w-]{1,512}$/.test(p.file_id) &&
    Number.isSafeInteger(p.width) && p.width > 0 && Number.isSafeInteger(p.height) && p.height > 0 &&
    p.width * p.height <= PIXELS && (p.file_size == null ||
    (Number.isSafeInteger(p.file_size) && p.file_size > 0 && p.file_size <= LIMIT)));
  return fits.sort((a, b) => b.width * b.height - a.width * a.height)[0];
}

export function sellerPhotos({ chat, botId, catalogue, authorization, api, sendText, sendDraft, now, nonce, download, clearReviews }) {
  const files = new Map(); // published UUIDs or local opaque keys -> private Telegram file IDs
  let pending;
  function prune(state) {
    const active = new Set(state.options.flatMap(o => o.coverPhoto && !o.coverPhoto.removed
      ? [o.coverPhoto.assetId ?? o.coverPhoto.localKey] : []));
    for (const key of files.keys()) if (!active.has(key)) files.delete(key);
  }

  async function previews(chatId, state) {
    prune(state);
    for (const [i, option] of state.options.entries()) {
      const cover = option.coverPhoto;
      if (!cover || cover.removed) continue;
      const file = files.get(cover.assetId ?? cover.localKey);
      if (!file) throw new Error("preview_unavailable");
      const scope = cover.local ? "Private chat draft only. This photo hasn’t been saved to the catalogue.\n" : "";
      const sent = await api("sendPhoto", { chat_id: chatId, photo: file,
        caption: `Proposed cover · ${i + 1}. ${option.name}\n${scope}Send another photo to replace it or /removephoto to remove it.` });
      if (!Number.isSafeInteger(sent?.message_id) || sent.message_id <= 0) throw new Error("preview_unavailable");
    }
  }

  async function apply(chatId, request, index) {
    const state = chat.view();
    if (request.revision !== state.revision || request.names[index] !== state.options[index]?.name)
      return sendText(chatId, "That draft changed. Use /draft, then resend your photo or removal request.");
    const name = request.names[index];
    if (request.photo) {
      let cover;
      try {
        const item = state.options[index];
        const canStage = catalogue && state.options.length === 1 && !item.weightGrams && !item.approximate;
        const target = canStage && await catalogue.photoTarget(authorization, name);
        if (target) {
          const photo = request.photo;
          const file = await api("getFile", { file_id: photo.file_id });
          if (file?.file_id !== photo.file_id || !/^photos\/[\w-]+\.jpe?g$/i.test(file?.file_path ?? "") ||
              !Number.isSafeInteger(file.file_size) || file.file_size < 1 || file.file_size > LIMIT ||
              (photo.file_size != null && photo.file_size !== file.file_size)) throw new Error("invalid_file");
          const jpeg = await download(file.file_path, LIMIT);
          if (jpeg.length !== file.file_size) throw new Error("invalid_file");
          cover = await catalogue.stagePhoto(authorization, target, jpeg, uploadKey(botId, request.updateId));
          if (!cover?.assetId || cover.productId !== target.productId || cover.draftRevision !== target.draftRevision)
            throw new Error("invalid_stage_result");
        } else cover = { local: true, localKey: nonce() };
        chat.setCover(request.revision, index, name, cover);
        files.set(cover.assetId ?? cover.localKey, request.photo.file_id);
      } catch {
        return sendText(chatId, "Could not attach the photo. Check the current product and draft, then resend one photo. Nothing was published.");
      }
    } else {
      const old = state.options[index].coverPhoto;
      if (!old || old.removed) return sendText(chatId, "There is no proposed photo to remove for this item.");
      chat.setCover(request.revision, index, name, old.local ? null : { ...old, removed: true });
    }
    clearReviews();
    return sendDraft(chatId, chat.view(), true);
  }

  async function choose(chatId, photo, updateId) {
    pending = null;
    const state = chat.view();
    if (!state.options.length) return sendText(chatId, "Start a product draft first, then send one photo.");
    const choices = state.options.flatMap((o, i) => photo || (o.coverPhoto && !o.coverPhoto.removed) ? [i] : []);
    if (!choices.length) return sendText(chatId, "There is no proposed photo to remove.");
    const request = { photo, updateId, names: state.options.map(o => o.name), revision: state.revision,
      choices, nonce: nonce(), expiresAt: now() + 300_000 };
    if (choices.length === 1) return apply(chatId, request, choices[0]);
    const rows = choices.map(i => [{ text: `${i + 1}. ${request.names[i]}`, callback_data: `photo:${request.nonce}:${i}` }]);
    rows.push([{ text: "Cancel", callback_data: `photo:${request.nonce}:cancel` }]);
    const sent = await sendText(chatId, photo ? "Which item is this photo for?" : "Remove the proposed photo from which item?",
      { inline_keyboard: rows });
    if (Number.isSafeInteger(sent?.message_id)) pending = { ...request, messageId: sent.message_id };
  }

  return {
    previews,
    reset() { files.clear(); pending = null; },
    remove(chatId) { return choose(chatId, null); },
    async receive(message, updateId) {
      pending = null;
      if (message.media_group_id || message.document)
        return sendText(message.chat.id, "Send one image as a photo. Albums and file attachments aren't supported.");
      const photo = rendition(message.photo);
      if (!photo) return sendText(message.chat.id, "Could not read a suitable image. Send a smaller photo.");
      if (message.caption) await sendText(message.chat.id, "The caption was ignored. Send listing edits in a separate text message.");
      return choose(message.chat.id, photo, updateId);
    },
    async callback(query) {
      const match = /^photo:([\w-]{24}):(cancel|\d+)$/.exec(query.data);
      const request = pending;
      const index = Number(match?.[2]);
      if (!match || !request || request.expiresAt <= now() || request.nonce !== match[1] ||
          request.messageId !== query.message.message_id || request.revision !== chat.view().revision ||
          (match[2] !== "cancel" && !request.choices.includes(index))) {
        await api("answerCallbackQuery", { callback_query_id: query.id, text: "Photo choice expired. Check the latest draft." });
        return sendDraft(query.message.chat.id, chat.view(), true);
      }
      pending = null;
      await api("answerCallbackQuery", { callback_query_id: query.id });
      if (match[2] === "cancel") return sendText(query.message.chat.id, "Photo change cancelled.");
      return apply(query.message.chat.id, request, index);
    },
  };
}
