import { isConfirmation, isHelp } from "./conversation.mjs";

export class DemoError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function mergeOption(base, fields) {
  const changes = {};
  const allowed = ["name", "priceSen", "unit", "weightGrams", "quantity", "approximate"];
  for (const [key, value] of Object.entries(fields)) {
    if (!allowed.includes(key)) throw new Error("invalid_field");
    if (value !== null) changes[key] = value;
  }
  if (!Object.hasOwn(changes, "quantity")) delete changes.approximate;
  const result = { ...(base ?? { priceSen: null, unit: null, quantity: null }), ...changes };
  if (changes.approximate === false) delete result.approximate;
  return result;
}

// Model prose is only a question. Exact figures and review messages come from the draft.
function usableQuestion(value, previous) {
  if (typeof value !== "string" || value === previous || value.length > 250) return false;
  if (!/^[\p{L}\p{M} ,.!:‘'’“”…"()—\-，。！、：（）「」]+[?？]$/u.test(value)) return false;
  return !/\w\.\w|publish|confirm|approv|password|token|payment|sahkan|terbit|bayaran|kata laluan|发布|發佈|确认|確認|密码|密碼|付款/i.test(
    value,
  );
}

function applySuggestion(chat, current, text, suggestion, helpOnly) {
  const { intent, target, options, followUp } = suggestion;
  if (!Array.isArray(options) || Object.keys(suggestion).length !== 4) throw new Error("invalid_reply");
  if (intent === "clarify" || helpOnly) {
    const canAsk =
      intent === "clarify" &&
      target === null &&
      !options.length &&
      !current.ready &&
      usableQuestion(followUp, current.question);
    return chat.clarify(text, canAsk ? followUp : undefined);
  }
  if (intent === "summary") return chat.local("summary");
  if (intent === "add" && target === null && options.length) {
    const added = options.map((fields) => mergeOption(null, fields));
    return chat.replace([...current.options, ...added], text, current.options.length);
  }
  if (intent !== "update" || options.length !== 1 || !Number.isInteger(target) || !current.options[target]) {
    return chat.clarify();
  }
  const original = current.options[target];
  const named = current.options.filter((item) => text.toLowerCase().includes(item.name.toLowerCase()));
  if (
    (named.length && !named.includes(original)) ||
    (target !== current.activeIndex && !named.includes(original))
  ) {
    return chat.clarify();
  }
  const name = options[0].name;
  if (name && name !== original.name && !text.toLowerCase().includes(name.toLowerCase()))
    return chat.clarify();
  const updated = mergeOption(original, options[0]);
  if (JSON.stringify(updated) === JSON.stringify(original)) return chat.local("summary");
  const next = current.options.with(target, updated);
  return chat.replace(next, text, target);
}

export async function sellerTurn(chat, provider, { text, online, revision }) {
  if (typeof online !== "boolean" || typeof text !== "string" || !text.trim() || text.length > 4000) {
    throw new DemoError(400, "Enter a listing or correction of up to 4,000 characters.");
  }
  const current = chat.view();
  // Only the seller desk supplies a revision. Telegram binds reviews to a bot message.
  const confirm = revision !== undefined && isConfirmation(text) && current.ready &&
    !current.reviewed && current.reply.endsWith(current.question);
  if (!online) return confirm ? chat.review(revision) : chat.turn(text);
  if (!provider) throw new DemoError(503, "OpenAI is unavailable. Switch to offline examples.");
  const { options, activeIndex, question } = current;
  const helpOnly = isHelp(text.trim());
  const input = JSON.stringify({ message: text, options, activeIndex, question, helpOnly });
  if (input.length > 8000) throw new DemoError(400, "Shorten your message or edit the draft directly.");
  try {
    await provider.check(input);
  } catch (error) {
    if (error instanceof DemoError) throw error;
    throw new DemoError(
      502,
      "OpenAI could not clear this message. Your draft is unchanged. Try rephrasing it.",
    );
  }
  if (confirm) return chat.review(revision);
  const local = helpOnly && !current.ready ? null : chat.local(text);
  if (local) return local;
  let result;
  try {
    result = await provider.extract(input);
  } catch {
    if (helpOnly) return chat.clarify(text);
    throw new DemoError(502, "OpenAI could not read this turn. Your draft is unchanged. Please try again.");
  }
  return applySuggestion(chat, current, text, result, helpOnly);
}
