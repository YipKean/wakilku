import { candidates, conflictingReference, isQuestion, nameKey, uncertain } from "./references.mjs";
import { readPrices, mentionsMoney, hasBundlePrice, isOtherPrice, samePriceBasis, setsSellingPrice } from "./money.mjs";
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

function supportsChanges(text, fields, item) {
  const prices = readPrices(text);
  const basis = item.unit ? item : { unit: fields.unit, weightGrams: fields.weightGrams };
  if (fields.priceSen != null && (prices.length !== 1 || prices[0].sen !== fields.priceSen ||
      hasBundlePrice(text) || isOtherPrice(text) || !samePriceBasis(text, basis) || /harga sama|same price|价格不变|價格不變/i.test(text))) return false;
  if (fields.priceSen == null && mentionsMoney(text)) return false;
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
    if (target !== context.activeIndex || (!(context.pendingEdit && context.pendingField === "priceSen") && !/^(?:(?:it|this|that|make that|make this|per|in|about|around|one|satu|dalam|lebih kurang)\b|rm\s*\d|\d|一|每)/i.test(evidence)))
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

// Add suggestions have no per-option evidence. Bind each price to the named item's clause.
function supportsAddedPrices(text, added) {
  const prices = readPrices(text);
  if (hasBundlePrice(text) || (prices.length && isOtherPrice(text)) || prices.length !== added.filter(option => option.priceSen != null).length) return false;
  if (!prices.length) return !mentionsMoney(text);
  const message = text.toLowerCase();
  let offset = 0;
  const positions = [];
  for (const option of added) {
    const name = option.name?.toLowerCase();
    if (!name) return false;
    const start = message.indexOf(name, offset);
    if (start < 0) return false;
    offset = start + name.length;
    positions.push({ start, end: offset });
  }
  return added.every(({ priceSen }, i) => {
    const end = positions[i + 1]?.start ?? text.length;
    const clause = prices.filter(p => p.start >= positions[i].end && p.end <= end);
    if (priceSen == null) return !clause.length;
    if (clause.length !== 1 || clause[0].sen !== priceSen || !samePriceBasis(text.slice(positions[i].end, end), added[i])) return false;
    const start = i === 0 ? 0 : positions[i].start;
    const statement = text.slice(start, end).replace(/[\s,;，、]*(?:(?:and|dan|和)\s*)?$/iu, "");
    const amount = { start: clause[0].start - start, end: clause[0].end - start };
    return setsSellingPrice(statement, amount, added[i].name);
  });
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
  if (current.pendingEdit && current.pendingField === "priceSen") {
    const answer = edits[0];
    if (intent !== "update" || options.length || edits.length !== 1 || answer?.target !== current.activeIndex ||
        answer.changes?.priceSen == null || Object.entries(answer.changes).some(([k, v]) => k !== "priceSen" && v != null))
      return chat.clarify(text);
  }
  if (intent !== "priceQuestion" && (isQuestion(text) || uncertain(text))) {
    const [proposal] = edits;
    if (!current.pendingEdit && isQuestion(text) && edits.length === 1 && proposal?.evidence === text && validTarget(proposal, current))
      return chat.priceQuestion(proposal.target, null);
    return chat.clarify(text);
  }
  if (intent === "add" && !edits.length && options.length) {
    if (current.options.length && !/\b(?:add|new|another|tambah|baru)\b|新增|加一/iu.test(text) &&
        current.options.some(({ name }) => mentions(text, nameKey(name).split(" ")[0])))
      return chat.clarify(text);
    const added = options.map((fields) => mergeOption(null, fields));
    if (!supportsAddedPrices(text, added)) return chat.clarify(text);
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
        !validTarget(edit, current)) return chat.clarify(text);
    const changingPrice = !inquiry && changes.priceSen != null;
    const singleTarget = edits.length === 1 && evidence.trim() === text.trim() && !current.pendingEdit;
    if (!supportsChanges(evidence, changes, next[target]) ||
        (changingPrice && !setsSellingPrice(evidence, readPrices(evidence)[0], edit.reference,
          target === current.activeIndex && current.pendingField === "priceSen")))
      return changingPrice && singleTarget ? chat.askAmount(target) : chat.clarify(text);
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
  const assertCurrent = () => {
    const latest = chat.view();
    if (latest.revision !== current.revision || latest.questionId !== current.questionId)
      throw new DemoError(409, "Draft or question changed. Try again.");
  };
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
  assertCurrent();
  if (confirm) return chat.review(revision);
  const local = helpOnly && !current.ready && !current.pendingEdit ? null : chat.local(text, true);
  if (local) return local;
  let result;
  try {
    result = await provider.extract(input);
  } catch {
    signal?.throwIfAborted();
    assertCurrent();
    if (helpOnly) return chat.clarify(text);
    throw new DemoError(502, "OpenAI could not read this turn. Your draft is unchanged. Please try again.");
  }
  signal?.throwIfAborted();
  assertCurrent();
  return applySuggestion(chat, { ...current, ...context }, text, result, helpOnly);
}
