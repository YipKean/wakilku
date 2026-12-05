import { createHash, randomUUID } from "node:crypto";

const preset = Object.freeze({
  botId: "wakilku-demo-bot",
  shopId: "11111111-1111-4111-8111-111111111111",
  productId: "22222222-2222-4222-8222-222222222222",
  seller: Object.freeze({ chatId: "seller-private-chat", senderId: "seller-demo-user", role: "seller" }),
  buyer: Object.freeze({ chatId: "buyer-private-chat", senderId: "buyer-demo-user", role: "buyer" }),
});

function contextFor(update) {
  if (update.bot_id !== preset.botId) return null;
  if (update.chat_id === preset.seller.chatId && update.sender_id === preset.seller.senderId) {
    return { ...preset.seller, shopId: preset.shopId };
  }
  if (update.chat_id === preset.buyer.chatId && update.sender_id === preset.buyer.senderId) {
    return { ...preset.buyer, shopId: preset.shopId };
  }
  return null;
}

function validUpdate(update) {
  const allowed = new Set([
    "bot_id",
    "update_id",
    "chat_id",
    "sender_id",
    "chat_type",
    "type",
    "text",
    "voice_ref",
    "receipt_ref",
    "callback_id",
  ]);
  return (
    update &&
    typeof update === "object" &&
    !Array.isArray(update) &&
    (Object.getPrototypeOf(update) === Object.prototype || Object.getPrototypeOf(update) === null) &&
    Object.keys(update).every((key) => allowed.has(key)) &&
    Object.entries(update).every(([key, value]) =>
      key === "update_id" ? Number.isSafeInteger(value) : typeof value === "string",
    ) &&
    Number.isSafeInteger(update.update_id) &&
    update.update_id > 0 &&
    typeof update.bot_id === "string" &&
    typeof update.chat_id === "string" &&
    typeof update.sender_id === "string" &&
    typeof update.chat_type === "string"
  );
}

export function createTelegramMock({
  screen,
  sellerHandler,
  buyerHandler,
  receiptHandler,
  sellerDecision,
  transcribe,
  send,
  currentRevision,
  now = () => Date.now(),
}) {
  for (const [name, value] of Object.entries({
    screen,
    sellerHandler,
    buyerHandler,
    receiptHandler,
    sellerDecision,
    transcribe,
    send,
    currentRevision,
  })) {
    if (typeof value !== "function") throw new TypeError(`${name} must be a function`);
  }

  const trustedSource = Object.freeze({ kind: "trusted_mock_source" });
  // These in-memory maps are scoped to a short local rehearsal process.
  const updates = new Map();
  const callbacks = new Map();

  async function deliver(chatId, text, callbackSpec) {
    const callback = callbackSpec ? { id: randomUUID(), ...callbackSpec } : null;
    let response;
    try {
      response = await send({ chatId, text, callbackId: callback?.id ?? null });
    } catch {
      return { delivery: "unresolved", acknowledged: false, callbackId: null };
    }
    if (response?.status === "confirmed") {
      if (callback)
        callbacks.set(callback.id, {
          botId: preset.botId,
          chatId,
          senderId: preset.seller.senderId,
          shopId: preset.shopId,
          role: "seller",
          action: callback.action,
          revision: callback.revision,
          productId: callback.productId,
          expiresAt: now() + 5 * 60 * 1000,
          used: false,
        });
      return { delivery: "confirmed", acknowledged: true, callbackId: callback?.id ?? null };
    }
    if (response?.status === "ambiguous")
      return { delivery: "unresolved", acknowledged: false, callbackId: null };
    if (response?.status === "failed") return { delivery: "failed", acknowledged: false, callbackId: null };
    return { delivery: "unresolved", acknowledged: false, callbackId: null };
  }

  function remember(key, entry) {
    updates.set(key, entry);
    return entry.promise;
  }

  async function dispatch(source, update) {
    if (source !== trustedSource)
      return { status: "rejected", reason: "untrusted_source", acknowledged: false };
    if (
      update &&
      typeof update === "object" &&
      ["role", "shop_id", "actor_id", "action", "revision", "product_id"].some((key) =>
        Object.hasOwn(update, key),
      )
    ) {
      return { status: "rejected", reason: "caller_context_forbidden", acknowledged: false };
    }
    if (!validUpdate(update)) return { status: "rejected", reason: "invalid_update", acknowledged: false };
    if (update.chat_type !== "private")
      return { status: "rejected", reason: "private_chat_required", acknowledged: false };
    const context = contextFor(update);
    if (!context) return { status: "rejected", reason: "unmapped_private_sender", acknowledged: false };
    const type = update.type ?? "text";
    if (!["text", "voice", "receipt", "callback"].includes(type)) {
      return { status: "rejected", reason: "unsupported_update_type", acknowledged: false };
    }
    if (
      (type === "voice" && (!update.voice_ref?.trim() || update.voice_ref.length > 120)) ||
      (type === "receipt" && (!update.receipt_ref?.trim() || update.receipt_ref.length > 120)) ||
      (type === "callback" && (!update.callback_id?.trim() || update.callback_id.length > 100))
    ) {
      return { status: "rejected", reason: "invalid_reference", acknowledged: false };
    }
    if (type === "receipt" && context.role !== "buyer") {
      return { status: "rejected", reason: "buyer_receipt_required", acknowledged: false };
    }
    const key = `${update.bot_id}:${update.update_id}`;
    const fingerprint = createHash("sha256")
      .update(
        JSON.stringify(
          Object.fromEntries(
            Object.keys(update)
              .sort()
              .map((field) => [field, update[field]]),
          ),
        ),
      )
      .digest("hex");
    if (updates.has(key)) {
      const previous = updates.get(key);
      return previous.fingerprint === fingerprint
        ? previous.promise
        : { status: "rejected", reason: "update_id_reused", acknowledged: false };
    }

    const work = processUpdate(update, context);
    return remember(key, { fingerprint, promise: work });
  }

  async function processUpdate(update, context) {
    const type = update.type ?? "text";
    if (type === "callback") return processCallback(update, context);
    if (type === "receipt") {
      const result = await receiptHandler({
        receiptRef: update.receipt_ref,
        purpose: "review_only",
        context,
      });
      const delivery = await deliver(context.chatId, result?.reply ?? "Receipt reference queued for review.");
      return { status: "receipt_review_only", ...delivery };
    }

    let text = update.text;
    if (type === "voice") {
      text = await transcribe(update.voice_ref);
    }
    if (typeof text !== "string") return { status: "rejected", reason: "invalid_text", acknowledged: false };
    if (!text.trim() || text.length > 8000) {
      const delivery = await deliver(
        context.chatId,
        "I cannot process that yet. Please rephrase or try again.",
      );
      return { status: "held", reason: "invalid_input", ...delivery };
    }

    const verdict = await screen(context.role, text);
    if (verdict?.route !== "continue_untrusted") {
      const message =
        verdict?.route === "block"
          ? "I cannot help with that request."
          : "I cannot process that yet. Please rephrase or try again.";
      const delivery = await deliver(context.chatId, message);
      return { status: verdict?.route === "block" ? "blocked" : "held", ...delivery };
    }

    const result =
      context.role === "seller"
        ? await sellerHandler({ text, context })
        : await buyerHandler({ text, context });
    const callbackSpec = context.role === "seller" ? validCallback(result?.callback) : null;
    const delivery = await deliver(
      context.chatId,
      result?.reply ?? "I could not prepare a reply.",
      callbackSpec,
    );
    return { status: context.role === "seller" ? "seller_replied" : "buyer_replied", ...delivery };
  }

  async function processCallback(update, context) {
    const callback = callbacks.get(update.callback_id);
    if (
      !callback ||
      callback.used ||
      callback.expiresAt <= now() ||
      context.role !== "seller" ||
      context.chatId !== callback.chatId ||
      context.senderId !== callback.senderId ||
      context.shopId !== callback.shopId ||
      update.bot_id !== callback.botId
    ) {
      return { status: "rejected", reason: "invalid_callback", acknowledged: false };
    }
    callback.used = true;
    const current = await currentRevision({ shopId: callback.shopId, productId: callback.productId });
    if (current !== callback.revision) {
      return { status: "rejected", reason: "stale_callback", acknowledged: false };
    }
    const result = await sellerDecision({
      action: callback.action,
      revision: callback.revision,
      productId: callback.productId,
      context: { role: context.role, actorId: context.senderId, shopId: context.shopId },
    });
    if (result?.ok !== true) {
      return {
        status: "simulated_seller_decision_rejected",
        reason: "seller_decision_failed",
        acknowledged: false,
      };
    }
    const delivery = await deliver(context.chatId, result?.reply ?? "Simulated seller decision recorded.");
    return {
      status: "simulated_seller_decision",
      action: callback.action,
      revision: callback.revision,
      ...delivery,
    };
  }

  function validCallback(value) {
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value) ||
      !["confirm_import", "reject_import", "approve_exception", "reject_exception"].includes(value.action) ||
      !Number.isSafeInteger(value.revision) ||
      value.revision < 1 ||
      value.productId !== preset.productId
    )
      return null;
    return { action: value.action, revision: value.revision, productId: value.productId };
  }

  return { source: trustedSource, dispatch };
}
