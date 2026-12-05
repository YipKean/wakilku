import { randomUUID } from "node:crypto";

const requests = {
  shop_links: ["show shop links", "show me the shop links", "show me their shop links", "tunjukkan pautan kedai"],
  availability: ["ask seller bot about availability", "ask the seller about availability", "ask the seller if this is in stock", "tanya penjual tentang stok"],
  pack_options: ["ask the seller about pack options", "ask the seller about pack sizes", "tanya penjual tentang saiz pek"],
  pickup: ["ask the seller about pickup", "ask the seller bot about pickup for this item", "ask the seller about collection", "tanya penjual tentang pengambilan"],
  instagram: [
    "instagram", "instagram kedai", "instagram kedai ni", "ig kedai ni", "boleh bagi instagram kedai ni",
    "what's their instagram", "what is their instagram", "can i have their instagram", "show me their instagram",
  ],
  human_support: [
    "human support", "human support please", "nak cakap dengan manusia", "nak bercakap dengan manusia",
    "can i talk to the seller", "can i speak to a human", "i want to talk to a human",
  ],
};

export function requestedAction(text) {
  if (typeof text !== "string" || text.length > 240) return;
  const request = text.trim().toLowerCase().replace(/[?.!]$/, "").replace(/\s+/g, " ");
  return Object.keys(requests).find(action => requests[action].includes(request));
}

// Button IDs are returned only in widget-private result metadata. Each enquiry
// button keeps one delivery ID even if the host retries its call.
export function createContactConsent() {
  const buttons = new Map();
  function button(product, action, request_id) {
    if (buttons.size >= 4096) buttons.delete(buttons.keys().next().value);
    const id = randomUUID();
    buttons.set(id, { product_id: product.product_id, seen_terms_version: product.terms_version,
      action, request_id, expires: Date.now() + 10 * 60_000 });
    return id;
  }
  return {
    enquiryButton: button,
    buttonsFor(selection) {
      const actions = { shop_links: button(selection.product, "shop_links") };
      if (selection.seller_bot.status === "available") {
        for (const topic of ["availability", "pickup", "pack_options"]) {
          const requestId = randomUUID();
          actions[topic === "availability" ? "request_id" : topic + "_request_id"] = requestId;
          actions[topic] = button(selection.product, topic, requestId);
        }
      }
      return actions;
    },
    action(args, meta) {
      const turn = meta?.["wakilku/buyer-turn"];
      if (turn !== undefined) {
        if (turn?.product_id !== args.product_id || turn?.seen_terms_version !== args.seen_terms_version) return;
        return requestedAction(turn?.text);
      }
      const click = buttons.get(args.widget_action_id);
      if (click && click.expires > Date.now() && click.product_id === args.product_id &&
          click.seen_terms_version === args.seen_terms_version && click.request_id === args.request_id) return click.action;
    },
  };
}
