import { randomBytes, randomUUID } from "node:crypto";
import { budgetLine } from "../replies.mjs";

const help = "Browse the WakilKu catalogue with /browse, or send a product name like “matcha cookies”.\n\nTry “biskut bawah RM30 dekat Puchong” to filter by price and area. Choose an item to see the shop’s options for stock, pickup and links. To check a budget, send “12 pieces RM50” or “2 packs under RM50”.";
const budgetHint = "How many pieces or packs do you need, and what is your budget? Try “12 pieces RM50” or “2 packs under RM50”.";
const topics = { availability: "stock", pickup: "pickup", pack_options: "pack sizes" };
const typedActions = new Map([
  ["ask the seller if this is in stock", "availability"], ["ask the seller about availability", "availability"],
  ["tanya penjual tentang stok", "availability"], ["ask the seller about pickup", "pickup"],
  ["ask the seller about collection", "pickup"], ["tanya penjual tentang pengambilan", "pickup"],
  ["ask the seller about pack sizes", "pack_options"], ["show shop links", "shop_links"],
]);
const quantityWords = { satu: 1, dua: 2, tiga: 3, one: 1, two: 2, three: 3 };

function sen(amount) {
  const [ringgit, fraction = ""] = amount.split(".");
  return Number(ringgit) * 100 + Number(fraction.padEnd(2, "0"));
}

function budgetInput(text) {
  const match = text.match(/^(\d{1,7}|satu|dua|tiga|one|two|three)\s+(pieces?|pcs|biji|packs?|boxes|box|kotak|pek)\s+(?:(under|below|bawah|max|for|at most)\s+)?rm\s*(\d{1,9}(?:\.\d{1,2})?)(?:\s+boleh)?[?.!]?$/iu);
  if (!match) return;
  const quantity = quantityWords[match[1]] ?? Number(match[1]);
  if (quantity < 1 || quantity > 1_000_000) return;
  return { quantity, quantity_unit: /^(pieces?|pcs|biji)$/.test(match[2]) ? "pieces" : "packs",
    budget_sen: sen(match[4]), strict_budget: ["under", "below", "bawah"].includes(match[3]) };
}

function searchInput(text) {
  if (text.length > 120) return;
  const phrase = text.toLowerCase().replace(/[?!]+$/, "").replace(/^(?:ada|do you have|can i find|i want)\s+/, "");
  const cap = /(?:^|\s)(under|below|bawah|up to|max)\s+rm\s*(\d{1,9}(?:\.\d{1,2})?)(?=\s|$)/u;
  const price = phrase.match(cap);
  const [query, area] = phrase.replace(cap, " ").trim().split(/\s+(?:in|near|dekat|di)\s+/u, 2);
  // Only a product phrase, locality and numeric ceiling enter the catalogue search.
  for (const field of [query, area].filter(Boolean)) {
    if (!/^[\p{L}\p{M}][\p{L}\p{M}'’ -]*$/u.test(field)) return;
  }
  const args = {};
  if (query) args.query = query.trim();
  if (area) args.area = area.trim();
  if (price) {
    args.max_price_sen = sen(price[2]) - Number(["under", "below", "bawah"].includes(price[1]));
    if (args.max_price_sen < 0) return;
  }
  return args;
}

function privateBuyer(chat, sender) {
  return chat?.type === "private" && Number.isSafeInteger(chat.id) && chat.id > 0 &&
    sender?.id === chat.id && sender.is_bot === false;
}

export function createBuyer({ callTool, api, botId, pickups, demo = false, now = Date.now }) {
  const sessions = new Map();

  async function present(id, state, text, buttons = [], image) {
    const nonce = randomBytes(9).toString("base64url");
    const rows = buttons.map(([label, action]) => [{ text: label, callback_data: nonce + "." + action }]);
    const markup = rows.length ? { inline_keyboard: rows } : undefined;
    const sendText = (part, keyboard) => api("sendMessage", {
      chat_id: id, text: part, link_preview_options: { is_disabled: true }, reply_markup: keyboard,
    });
    let sent;
    if (image && text.length <= 1024) {
      sent = await api("sendPhoto", { chat_id: id, photo: image, caption: text, reply_markup: markup });
    } else {
      if (image) await api("sendPhoto", { chat_id: id, photo: image });
      // Long published link lists may exceed Telegram's message limit.
      let remaining = text;
      while (remaining.length > 4000) {
        const newline = remaining.lastIndexOf("\n", 4000);
        const end = newline > 0 ? newline : 4000;
        await sendText(remaining.slice(0, end));
        remaining = remaining.slice(end).trimStart();
      }
      sent = await sendText(remaining, markup);
    }
    if (!Number.isSafeInteger(sent?.message_id)) throw new Error("Telegram delivery unconfirmed");
    sessions.delete(id);
    if (sessions.size >= 2000) sessions.delete(sessions.keys().next().value);
    sessions.set(id, { ...state, nonce, messageId: sent.message_id, actions: new Set(buttons.map(b => b[1])),
      expires: now() + 20 * 60_000 });
  }

  function reply(id, text) {
    return api("sendMessage", { chat_id: id, text, link_preview_options: { is_disabled: true } });
  }

  async function tool(name, args, meta) {
    const result = await callTool(name, args, meta);
    const text = result?.content?.find(b => b.type === "text")?.text;
    if (result?.isError || !result?.structuredContent || !text) throw new Error("Catalogue unavailable");
    return { data: result.structuredContent, text, contact: result._meta?.["wakilku/contact-buttons"] ?? {},
      image: result.content.find(b => b.type === "image" && ["image/jpeg", "image/png"].includes(b.mimeType))?.data };
  }

  function choices(items) {
    return items.map((item, i) => [items.length === 1 ? "Choose this product" : (i + 1) + ". " + item.name.slice(0, 50), "pick" + i]);
  }

  async function browse(id, args, offset = 0) {
    const result = await tool("search_products", { ...args, offset, limit: 3 });
    const items = result.data.products;
    const buttons = choices(items);
    if (items.length === 1) buttons.push(["Check my budget", "budget"]);
    const next = result.data.next_offset;
    if (Number.isSafeInteger(next)) buttons.push(["More products", "more"]);
    const text = demo ? "Ah Bakes catalogue\n" + result.text : result.text;
    await present(id, { items, args, next }, text, buttons, result.image);
  }

  function binding(item) {
    return { product_id: item.product_id, seen_terms_version: item.terms_version };
  }

  async function changed(id, result) {
    const items = result.data.status === "review_terms" ? result.data.products : [];
    await present(id, { items }, items.length ? result.text : "This listing is no longer available. Use /browse to see current items.", choices(items), result.image);
  }

  function selectedButtons(contact, localPickup) {
    const buttons = [["Check my budget", "budget"], ["Pickup and delivery", "profile"]];
    if (contact.shop_links) buttons.push(["Show shop links", "shop_links"]);
    for (const [key, label] of Object.entries(topics)) {
      if (contact[key] || (key === "pickup" && localPickup)) buttons.push(["Ask seller about " + label, key]);
    }
    return buttons;
  }

  async function choose(id, item) {
    if (!item) return reply(id, "Choose a product from the latest results or use /browse.");
    const result = await tool("select_product", binding(item));
    if (result.data.status !== "selected") return changed(id, result);
    const localPickup = pickups && pickups.shopId === result.data.product.business_id;
    const canAsk = result.data.seller_bot?.status === "available";
    let text = result.text;
    if (localPickup) text += "\nFor a specific pickup question, type /pickup followed by your question. The seller’s answer comes back here.";
    else if (!canAsk) text += "\nThis shop hasn’t connected a seller bot.";
    else if (!result.contact.pickup) text += "\nTo ask about pickup, send “Ask the seller about pickup”.";
    await present(id, { items: [result.data.product], selected: true, canAsk, localPickup, requests: {}, contact: result.contact },
      text, selectedButtons(result.contact, localPickup), result.image);
  }

  async function act(id, state, action, buyerText, originMessage) {
    if (/^pick[0-2]$/.test(action)) return choose(id, state.items[Number(action.slice(4))]);
    if (action === "browse") return browse(id, {});
    if (action === "more") return browse(id, state.args, state.next);
    if (action === "budget") return reply(id, budgetHint);
    const item = state.items[0];
    if (action === "profile" && state.selected) {
      const result = await tool("get_seller_profile", { business_id: item.business_id });
      return reply(id, result.text);
    }
    if (!state.selected) return;
    if (action === "pickup" && pickups && item.business_id === pickups.shopId) {
      const question = state.pickupQuestion ?? "Where and when can I pick up this item?";
      state.pickupId ??= randomUUID();
      const message = state.pickupMessage ?? originMessage ?? state.messageId;
      state.pickupMessage = message;
      pickups.queue({ id: state.pickupId, item, chat: id, message, question });
      const status = await pickups.update(state.pickupId).catch(() => "queued");
      if (status === "closed") return reply(id, "The shop could not accept that request. Use /browse to choose the current listing.");
      if (status === "queued") return reply(id, "Your pickup question is saved here. I’ll retry the shop and bring its answer back to this chat.");
      return reply(id, "Your pickup question reached " + item.seller + ". Use /pickups to see its answer here.");
    }
    const scope = binding(item);
    const meta = buyerText ? { "wakilku/buyer-turn": { ...scope, text: buyerText } } : undefined;
    const button = !buyerText && state.contact[action];
    if (!meta && !button) return;
    const args = button ? { ...scope, widget_action_id: button } : scope;
    if (action === "shop_links") {
      const result = await tool("select_product", args, meta);
      if (result.data.status !== "selected") return changed(id, result);
      const text = result.data.links?.length ? result.text : "No shop links to show. Try choosing the product again.";
      await present(id, state, text, selectedButtons(state.contact, state.localPickup));
      return;
    }
    if (!Object.hasOwn(topics, action)) return;
    if (!state.canAsk) return reply(id, "This shop hasn’t connected a seller bot.");
    // The same displayed enquiry reuses its key after a timeout or a repeated tap.
    state.requests[action] ??= state.contact[action === "availability" ? "request_id" : action + "_request_id"] ?? randomUUID();
    const result = await tool("contact_seller_bot", { ...args, topic: action, confirmed: true, request_id: state.requests[action] }, meta);
    if (["review_terms", "unavailable"].includes(result.data.status)) return changed(id, result);
    if (result.data.status === "confirmation_required") return reply(id, "Choose the product again for a fresh enquiry button.");
    return reply(id, result.text);
  }

  return async function handle(update) {
    const cb = update?.callback_query;
    const message = cb ? cb.message : update?.message;
    const id = message?.chat?.id;
    if (!privateBuyer(message?.chat, cb ? cb.from : message?.from)) return;
    if (["forward_origin","forward_from","forward_from_chat","forward_sender_name","forward_date","is_automatic_forward",
      "external_reply","sender_chat","via_bot","sender_business_bot"].some(key => Object.hasOwn(message, key))) return;
    let state = sessions.get(id);
    if (state && state.expires <= now()) { sessions.delete(id); state = undefined; }
    if (cb) {
      const [nonce, action] = String(cb.data).split(".");
      const valid = state && message.from?.id === botId && message.from?.is_bot === true &&
        message.message_id === state.messageId && nonce === state.nonce && state.actions.has(action) &&
        cb.data === nonce + "." + action;
      if (!valid) return api("answerCallbackQuery", { callback_query_id: cb.id, text: "This choice expired. Use the latest card or /browse." });
      await api("answerCallbackQuery", { callback_query_id: cb.id });
      return act(id, state, action);
    }
    const text = (message.text ?? "").trim().toLowerCase().replace(/^(\/\w+)@wakilku_buyer_bot(?=\s|$)/u, "$1");
    if (text === "/pickups") {
      const recent = pickups?.history(id) ?? [];
      if (!recent.length) return reply(id, "You have no saved pickup questions here.");
      for (const entry of recent) await reply(id, entry);
      return;
    }
    if (/^\/pickup(?:\s|$)/u.test(text)) {
      const item = state?.items?.[0];
      if (!state?.selected || !pickups || item.business_id !== pickups.shopId) return reply(id, "Choose a connected shop’s product from /browse first.");
      if (message.reply_to_message && message.reply_to_message.message_id !== state.messageId)
        return reply(id, "Choose the product again before sending this pickup question.");
      const question = message.text.trim().replace(/^\/pickup(?:@wakilku_buyer_bot)?\s*/iu, "");
      if (!question || question.length > 500) return reply(id, "Type /pickup followed by your question (up to 500 characters).");
      return present(id, { ...state, pickupQuestion: question, pickupId: randomUUID(), pickupMessage: message.message_id },
        "Send this question to " + item.seller + " about " + item.name + "?\n\n" + question, [["Send pickup question", "pickup"]]);
    }
    const requested = typedActions.get(text.replace(/[?.!]$/, "").replace(/\s+/g, " "));
    if (requested) {
      if (!state?.selected) return reply(id, "Choose a product from /browse first.");
      if (message.reply_to_message && message.reply_to_message.message_id !== state.messageId)
        return reply(id, "Use the latest product card to ask the seller.");
      if (requested === "pickup" && state.pickupQuestion) return reply(id, "Tap Send pickup question on the preview to send that wording.");
      return act(id, state, requested, message.text, message.message_id);
    }
    if (/^\/(start|help)(?:\s|$)/u.test(text)) {
      sessions.delete(id);
      return present(id, { items: [] }, (demo ? "You’re shopping the Ah Bakes catalogue.\n\n" : "") + help, [["Browse products", "browse"]]);
    }
    if (text === "/browse") return browse(id, {});
    if (text === "/find" || text === "/search") return reply(id, "Send a product name, for example “matcha cookies”.");
    const pick = text.match(/^(?:(?:\/choose|choose|pilih)\s+)?([1-3])[.!]?$/u);
    if (pick) return choose(id, state?.items[Number(pick[1]) - 1]);
    const budget = budgetInput(text.replace(/^\/budget\s+/u, ""));
    if (budget) {
      if (state?.items.length !== 1) return reply(id, "Choose one product first, then send your quantity and budget.");
      const result = await tool("check_product_budget", { product_id: state.items[0].product_id, ...budget });
      if (result.data.status === "unavailable") return changed(id, result);
      // A budget lookup may reveal revised terms. Require a new choice before any seller enquiry.
      const current = result.data.products[0];
      await present(id, { items: [current] }, current.name + "\n" + budgetLine(result.data), choices([current]));
      return;
    }
    if (text.startsWith("/budget") || /^\d+\s+(?:pieces?|packs?|boxes|pcs|kotak|biji)\b/u.test(text)) return reply(id, budgetHint);
    const query = text.replace(/^\/(?:find|search)\s+/u, "");
    const filters = query ? searchInput(query) : undefined;
    if (!filters) return reply(id, "Send a product name or use /browse to see the catalogue.");
    return browse(id, filters);
  };
}
