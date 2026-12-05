import { candidates, conflictingReference, isQuestion, nameKey, sen, uncertain } from "./references.mjs";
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
  if (changes.quantity != null && !changes.approximate) delete result.approximate;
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

const english = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" ");
const malay = "kosong satu dua tiga empat lima enam tujuh lapan sembilan sepuluh sebelas".split(" ");

function priceValues(text) {
  const values = [];
  for (const match of text.toLowerCase().matchAll(/\brm\s*(\d+(?:\.\d{1,2})?)(?![\d.,]\d|\d)|\b(\d+(?:\.\d{1,2})?|[a-z]+(?: belas)?)\s+ringgit\b/g)) {
    const value = match[1] ?? match[2];
    const words = value.split(" ");
    const n = Math.max(english.indexOf(words[0]), malay.indexOf(words[0]));
    const prefix = text.slice(0, match.index);
    if (/[-+−\d.,]\s*$|\b(?:hundred|thousand|puluh|ratus|ribu|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\s+$/i.test(prefix) ||
        /\bsen\b/i.test(text)) return [NaN];
    values.push(/^\d/.test(value) ? sen(value) : n > 0 ? (n + (words[1] ? 10 : 0)) * 100 : NaN);
  }
  return values;
}

function supportsChanges(text, fields) {
  const prices = priceValues(text);
  if (fields.priceSen != null && (prices.length !== 1 || prices[0] !== fields.priceSen ||
      /harga sama|same price|价格不变/i.test(text))) return false;
  if (fields.priceSen == null && prices.length) return false;
  if (fields.name && !text.toLowerCase().includes(fields.name.toLowerCase())) return false;
  if (fields.unit === "portion" ? !/by weight|ikut berat|按重量|per \d+\s*g/i.test(text) :
      fields.unit && !mentions(text, fields.unit)) return false;
  const weight = text.match(/(?<![\d.-])(\d+)\s*(?:g(?:rams?)?\b|克)/i);
  if ((weight || fields.weightGrams != null) && Number(weight?.[1]) !== fields.weightGrams) return false;
  const count = text.match(/(?<![\d.-])(\d+)\s*(?:pieces?|pcs|ketul|biji|个|個|片)|\bof\s+(\d+)\b/i);
  if (count || fields.quantity != null) {
    const estimate = /around|about|approx|lebih kurang|sekitar|大约|大約/i.test(text);
    if (Number(count?.[1] ?? count?.[2]) !== fields.quantity || !!fields.approximate !== estimate) return false;
  }
  return true;
}

function mentions(text, phrase) {
  return new RegExp("(?<![a-z0-9])" + RegExp.escape(nameKey(phrase)) + "(?![a-z0-9])", "iu").test(nameKey(text));
}

function validTarget({ reference, target, evidence }, context) {
  if (!Number.isInteger(target) || !context.options[target] || conflictingReference(evidence, context, target)) return false;
  if (reference === null) {
    if (target !== context.activeIndex || !/^(?:(?:it|this|that|make that|make this|per|in|about|around|one|satu|dalam|lebih kurang)\b|rm\s*\d|\d|一|每)/i.test(evidence))
      return false;
  } else {
    if (typeof reference !== "string" || !reference.trim() || !mentions(evidence, reference)) return false;
    const matches = candidates(reference, context);
    if (matches.length !== 1 || matches[0] !== target) return false;
  }
  return !context.options.some(({ name }, i) => i !== target &&
    (mentions(evidence, name) || (nameKey(name).split(" ")[0] !== nameKey(context.options[target].name).split(" ")[0] &&
      mentions(evidence, nameKey(name).split(" ")[0]))));
}

function applySuggestion(chat, current, text, suggestion, helpOnly) {
  const { intent, edits, options, followUp } = suggestion;
  if (!Array.isArray(edits) || !Array.isArray(options) || Object.keys(suggestion).length !== 4) throw new Error("invalid_reply");
  if (intent === "clarify" || helpOnly) {
    const canAsk =
      intent === "clarify" &&
      !edits.length &&
      !options.length &&
      !current.ready &&
      usableQuestion(followUp, current.question);
    return chat.clarify(text, canAsk ? followUp : undefined);
  }
  if (intent === "summary") return chat.local("summary");
  if (intent !== "priceQuestion" && (isQuestion(text) || uncertain(text))) return chat.clarify(text);
  if (intent === "add" && !edits.length && options.length) {
    if (current.options.length && !/\b(?:add|new|another|tambah|baru)\b|新增|加一/iu.test(text) &&
        current.options.some(({ name }) => mentions(text, nameKey(name).split(" ")[0])))
      return chat.clarify(text);
    const added = options.map((fields) => mergeOption(null, fields));
    return chat.replace([...current.options, ...added], text, current.options.length);
  }
  const inquiry = intent === "priceQuestion";
  if ((!inquiry && intent !== "update") || options.length || !edits.length ||
      (inquiry && edits.length !== 1)) return chat.clarify(text);

  const next = [...current.options];
  const seen = new Set();
  let remainder = text.trim();
  for (const edit of edits) {
    const { target, evidence, changes } = edit;
    if (!evidence?.trim() || !remainder.startsWith(evidence) || seen.has(target) ||
        !validTarget(edit, current) || !supportsChanges(evidence, changes)) return chat.clarify(text);
    remainder = remainder.slice(evidence.length).trim();
    if (seen.size + 1 < edits.length) {
      const separator = remainder.match(/^(?:[,;，、]\s*(?:(?:and|dan)\s+)?|(?:and|dan)\s+|和)/i);
      if (!separator) return chat.clarify(text);
      remainder = remainder.slice(separator[0].length).trim();
    }
    if (changes.name && changes.name !== next[target].name &&
        !/\b(?:rename|name|call|nama)\b|改名|名字/iu.test(evidence)) return chat.clarify(text);
    seen.add(target);
    next[target] = mergeOption(next[target], changes);
  }
  if (remainder) return chat.clarify(text);
  if (inquiry) return chat.priceQuestion(edits[0].target, edits[0].changes.priceSen);
  if (JSON.stringify(next) === JSON.stringify(current.options)) return chat.local("summary");
  return chat.replace(next, text, edits.length === 1 ? edits[0].target : current.activeIndex);
}

export async function sellerTurn(chat, provider, { text, online, revision, questionId = null }, signal) {
  signal?.throwIfAborted();
  if (typeof online !== "boolean" || typeof text !== "string" || !text.trim() || text.length > 4000) {
    throw new DemoError(400, "Enter a listing or correction of up to 4,000 characters.");
  }
  const current = chat.view();
  if (revision !== undefined && (current.revision !== revision || questionId !== current.questionId))
    throw new DemoError(409, "The draft or question changed. Check the latest draft.");
  // Only the seller desk supplies a revision. Telegram binds reviews to a bot message.
  const confirm = revision !== undefined && isConfirmation(text) && current.ready &&
    !current.pendingEdit && !current.reviewed && current.reply.endsWith(current.question);
  if (!online) return confirm ? chat.review(revision) : chat.turn(text);
  if (!provider) throw new DemoError(503, "OpenAI is unavailable. Switch to offline examples.");
  const context = chat.context();
  const helpOnly = isHelp(text.trim());
  const input = JSON.stringify({ message: text, ...context, helpOnly });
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
  signal?.throwIfAborted();
  if (chat.view().revision !== current.revision || chat.view().questionId !== current.questionId) throw new DemoError(409, "Draft changed. Try again.");
  if (confirm) return chat.review(revision);
  const local = helpOnly && !current.ready && !current.pendingEdit ? null : chat.local(text, true);
  if (local) return local;
  let result;
  try {
    result = await provider.extract(input);
  } catch {
    signal?.throwIfAborted();
    if (helpOnly) return chat.clarify(text);
    throw new DemoError(502, "OpenAI could not read this turn. Your draft is unchanged. Please try again.");
  }
  signal?.throwIfAborted();
  if (chat.view().revision !== current.revision) throw new DemoError(409, "Draft changed. Try again.");
  return applySuggestion(chat, { ...current, ...context }, text, result, helpOnly);
}
