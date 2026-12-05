const MAX_OPTIONS = 20;
const MAX_TEXT = 4000;
const MAX_PRICE = 100_000_000;
const MAX_QUANTITY = 1_000_000;
const validLabel = (value, limit) =>
  typeof value === "string" &&
  value.trim() &&
  value.length <= limit &&
  !/[\p{Cc}\p{Bidi_Control}\u2028\u2029]/u.test(value);

const copy = (state) => ({
  revision: state.revision,
  options: state.options.map((option) => ({ ...option })),
  reply: state.reply,
  ready: state.ready,
  reviewed: state.reviewed,
  activeIndex: state.activeIndex,
  question: state.question,
});

function validateOptions(options) {
  if (!Array.isArray(options) || options.length > MAX_OPTIONS) throw new TypeError("Invalid options");
  const required = ["name", "priceSen", "unit", "quantity"];
  for (const option of options) {
    if (
      !option ||
      typeof option !== "object" ||
      Array.isArray(option) ||
      required.some((key) => !Object.hasOwn(option, key)) ||
      Object.keys(option).some((key) => ![...required, "weightGrams", "approximate"].includes(key))
    )
      throw new TypeError("Invalid option fields");
    if (
      !validLabel(option.name, 120) ||
      (option.priceSen !== null &&
        (!Number.isSafeInteger(option.priceSen) || option.priceSen < 1 || option.priceSen > MAX_PRICE)) ||
      (option.unit !== null && !validLabel(option.unit, 40)) ||
      (option.quantity !== null &&
        (!Number.isSafeInteger(option.quantity) || option.quantity < 1 || option.quantity > MAX_QUANTITY)) ||
      (option.weightGrams !== undefined &&
        (!Number.isSafeInteger(option.weightGrams) ||
          option.weightGrams < 1 ||
          option.weightGrams > MAX_QUANTITY)) ||
      (option.approximate !== undefined && (option.approximate !== true || option.quantity === null))
    )
      throw new TypeError("Invalid option value");
  }
}

const incomplete = (o) =>
  o.priceSen === null ||
  o.unit === null ||
  ((o.quantity === null || o.unit === "portion") && o.weightGrams === undefined);
function sellerLanguage(text, current) {
  if (/^(?:add|update|please)\b/i.test(text)) return "en";
  if (/\b(jual|bukan|untuk|satu|ekor|ketul|harga|berapa|ayam|kotak|ringkasan|faham|jelas|berat)\b/i.test(text))
    return "ms";
  if (/卖|不明白|明白|不懂|怎么|怎麼|什麼|什么|按重量|[克罐包盒袋桶斤]$/.test(text)) return "zh";
  if (/understand|confused|explain|do you mean|by weight/i.test(text)) return "en";
  return current;
}

export const isConfirmation = (text) =>
  /^(?:yes(?:,? (?:please|confirm))?|confirm(?:ed)?|ya|betul|sah|sahkan|是的|确认|確認)[.!。！]?$/iu.test(text.trim());

export const isHelp = (text) =>
  /^(?:(?:i )?(?:don['’]?t|do not) (?:understand|get it)|i(?:['’]m| am) confused|(?:can you |please )?explain|what do you mean|help|huh|(?:saya )?(?:tak|tidak) (?:faham|jelas)|(?:我)?(?:不(?:太)?明白|不懂)|什么意思|什麼意思)[.!?。！？]*$/iu.test(
    text.trim(),
  );

const sen = (amount) => {
  const [ringgit, cents = ""] = amount.split(".");
  return Number(ringgit) * 100 + Number(cents.padEnd(2, "0"));
};
const money = (priceSen) => `RM${(priceSen / 100).toFixed(2)}`;

function formatOption(option, index) {
  const parts = [option.priceSen === null ? "price unknown" : money(option.priceSen)];
  const weighed = option.unit === "portion" && option.weightGrams;
  if (weighed) parts.push(`per ${option.weightGrams} g`);
  else if (option.unit)
    parts.push(
      `per ${option.unit}${option.approximate || option.quantity === null ? "" : ` of ${option.quantity}`}`,
    );
  if (!weighed && option.weightGrams !== undefined) parts.push(`${option.weightGrams} g`);
  if (option.approximate && option.quantity !== null) parts.push(`about ${option.quantity} pieces`);
  if ((!option.unit || weighed) && option.quantity && !option.approximate)
    parts.push(`${option.quantity} pieces`);
  return `${index + 1}. ${option.name} — ${parts.join(" · ")}`;
}

function nextQuestion(item, language, attempt = 0, one = false) {
  const say = (en, ms, zh) => ({ en, ms, zh })[language];
  if (!item && attempt) return say(
    "I couldn’t pick out a product. Try “Add butter cookies”. I’ll ask for the price next.",
    "Saya belum dapat kenal pasti produk. Cuba “Add biskut mentega”. Lepas itu saya tanya harganya.",
    "我还没看出你要卖什么。试着发“Add 牛油饼干”，我再问你价格。",
  );
  if (!item) return say("What would you like to sell?", "Nak jual apa?", "你想卖什么？");
  const { name, priceSen, unit, weightGrams } = item;
  if (!incomplete(item))
    return say(
      "Ready to confirm this draft? Reply “Yes” or tell me what to change.",
      "Betul semua? Balas “Ya” untuk sahkan draf atau beritahu apa yang nak diubah.",
      "这些都对吗？回复“确认”，或者告诉我要改哪里。",
    );
  if (priceSen === null) {
    if (!attempt) return say(`How much would ${name} cost?`, `Berapa harga ${name}?`, `${name} 卖多少钱？`);
    return say(
      `How much would you charge me for ${name}? You can write the price like “RM10”.`,
      `Kalau saya beli ${name}, saya bayar berapa? Tulis harga macam “RM10”.`,
      `我买一份 ${name} 要付多少钱？直接写价格就行，比如“RM10”。`,
    );
  }
  const price = money(priceSen);
  if (!unit) {
    const size = weightGrams ? weightGrams + " g " : "";
    if (one)
      return say(
        `When you say one, do you mean a ${size}pack of ${name}, a tin, or something else?`,
        `Maksudnya satu pek ${name}, satu tin atau yang lain?`,
        `你说的“一”是指一包 ${name}、一罐，还是别的？`,
      );
    if (attempt > 1)
      return say(
        `Imagine I’m buying ${name} from you. How would you finish “${price} gets you …”? A word like “bag” or “by weight” is enough.`,
        `Kalau saya beli ${name} dengan ${price}, saya dapat apa? Jawab “pek”, “tin” atau “ikut berat” pun boleh.`,
        `假如我付 ${price} 买 ${name}，你会怎么给我？说“一袋”“一罐”或“按重量卖”就行。`,
      );
    if (attempt)
      return say(
        `I mean what the customer takes home. If you put ${weightGrams ? size + "of " : ""}${name} in a bag, say “bag”. If you weigh it out for each customer, say “by weight”.`,
        `Maksud saya, macam mana pelanggan bawa balik ${name}? Kalau dalam pek, jawab “satu pek”. Kalau ditimbang, jawab “ikut berat”.`,
        `我是想问，客人买 ${name} 时拿到的是什么？装罐就说“一罐”，装袋就说“一袋”。如果是称了卖，就说“按重量卖”。`,
      );
    if (weightGrams)
      return say(
        `I've got ${price} for ${size}of ${name}. Does it come in a bag or tin, or do you sell it by weight?`,
        `Untuk ${size}${name} pada harga ${price}, pelanggan dapat satu pek, satu tin atau beli ikut berat?`,
        `${name} 是 ${weightGrams} 克 ${price}。是一袋、一罐，还是按重量卖？`,
      );
    return say(
      `How do you sell ${name} for ${price}? You can give me the size too, like “a box, 500 g”.`,
      `Kalau saya beli ${name} dengan ${price}, saya dapat berapa ketul atau satu pek?`,
      `花 ${price} 买 ${name}，拿到的是一包、一个，还是别的？`,
    );
  }
  if (unit === "portion" && attempt)
    return say(
      "What would the scale read? You can say “500 g”, for example.",
      "Berapa beratnya bila ditimbang? Contohnya “500 g”.",
      "放上秤有多重？比如“500 克”。",
    );
  if (unit === "portion")
    return say(
      `How many grams of ${name} does ${price} buy?`,
      `${price} dapat berapa gram ${name}?`,
      `${price} 能买多少克 ${name}？`,
    );
  if (attempt)
    return say(
      `What's inside one ${unit}? A weight like “300 g” is enough. You can also say “about 5 pieces” if the count varies.`,
      `Berat satu ${unit} pun cukup. Contohnya “300 g” atau “lebih kurang 5 biji”.`,
      `每份多重？说“300 克”就行。如果按个数卖，也可以说“大约5个”。`,
    );
  return say(
    `How much goes in each ${unit} of ${name}? A weight or piece count is enough.`,
    `Berapa gram atau berapa biji ${name} dalam satu ${unit}?`,
    `每份 ${name} 有多重，或者有几个？`,
  );
}

const portionPattern =
  /^(?:(?:per|for|in)\s+)?(?:(?:a|one|satu)\s+|[1一]\s*)?(jug|tong|tin|box|pack|jar|bag|cup|loaf|pek|kotak|罐|盒|包|袋|桶|杯)(?:(?:\s*,\s*|\s+)(\d+)\s*(?:g|grams?|克)|\s+(?:of\s+)?(\d+))?[.!。！]?$/iu;

function parsePortion(text) {
  const byGrams = text.match(/^(?:per|for)\s+(\d+)\s*(?:g|grams?|克)[.!]?$/i);
  if (byGrams) return { unit: "portion", weightGrams: Number(byGrams[1]) };
  const part = text.match(portionPattern);
  if (!part) return null;
  return {
    unit: part[1].toLowerCase(),
    ...(part[2] && { weightGrams: Number(part[2]) }),
    ...(part[3] && { quantity: Number(part[3]) }),
  };
}

const splitList = (text) => text.split(/\s*[,;\n]\s*(?:(?:and|dan)\s+)?|\s+(?:and|dan)\s+/i);
const nameKey = (name) => name.trim().toLowerCase().replace(/\.\s+|\s+/g, " ");

// An unnamed list follows the displayed order. Otherwise only the first
// price can be unnamed. Resolve named prices before looking for its target.
function assignPrices(text, { options, activeIndex }) {
  const prices = splitList(text.replace(/[.!]$/, "")).map((part) =>
    part.match(/^(?:(.+?)\s+)?RM\s*(\d+(?:\.\d{1,2})?)(?:\s+(?:for|untuk)\s+(.+))?$/i),
  );
  if (prices.some((p) => !p || (p[1] && p[3]))) return null;
  const missing = options.filter((o) => o.priceSen === null);
  const ordered = prices.every((p) => !p[1] && !p[3]);
  if (ordered && (missing.length !== prices.length || missing[0] !== options[activeIndex])) return null;
  const updates = new Map();
  for (const [i, [, before, amount, after]] of prices.entries()) {
    const name = before ?? after;
    if (!ordered && !name && i === 0) continue;
    let item = ordered ? missing[i] : null;
    if (name) {
      const matches = options.filter((o) => nameKey(o.name) === nameKey(name));
      if (matches.length !== 1) return null;
      [item] = matches;
    }
    if (!item || updates.has(item)) return null;
    updates.set(item, sen(amount));
  }
  if (updates.size < prices.length) {
    const active = options[activeIndex];
    const remaining = missing.filter((o) => !updates.has(o));
    const item = active?.priceSen === null ? active : remaining.length === 1 ? remaining[0] : null;
    if (!item || updates.has(item)) return null;
    updates.set(item, sen(prices[0][2]));
  }
  return options.map((o) => updates.has(o) ? { ...o, priceSen: updates.get(o) } : o);
}

// Only guess a short name offline. Online, let extraction distinguish names from conversation.
function openingName(text) {
  const name = text.trim().replace(/[.!。！]$/, "");
  if (!/^[\p{L}][\p{L} '&-]{0,118}$/u.test(name) || name.split(/\s+/).length > 5) return null;
  if (/\b(?:i|you|what|how|why|can|please|hi|hey|hello|add|update|sell|no|not|never|cancel|stop|ok|okay|thanks|rm|ringgit|or|saya|jual|tak|tidak|bukan|jangan)\b|n['’]t\b|[不吗嗎]|你好/i.test(name))
    return null;
  return name;
}

function parseOptions(text) {
  if (/\b(bukan|not|jangan|cancel|tak|tidak|no|never)\b|n['’]t\b|[-−+]\s*RM/i.test(text)) return null;
  const options = [];
  const segments = text
    .trim()
    .replace(/^add\s+/i, "")
    .split(/\s+(?:and|dan)\s+|,(?!\s*\d)\s*|\s+(?=satu ekor\s+RM)/i);
  for (const segment of segments) {
    const match = segment.trim().match(/^([^\d]*?)\bRM\s*(\d+(?:\.\d{1,2})?)(?:\s+(.+))?$/i);
    if (!match) return null;
    const name = match[1].trim() || options.at(-1)?.name;
    if (!name) return null;
    const whole = /\bsatu ekor$/i.test(name);
    const portion = match[3] && parsePortion(match[3]);
    if (match[3] && (whole || !portion)) return null;
    options.push({
      name,
      priceSen: sen(match[2]),
      unit: whole ? "ekor" : null,
      quantity: whole ? 1 : null,
      ...portion,
    });
  }
  return options;
}

export function createConversation(reviewPrompts = {}) {
  let language = "en";
  let helpAttempts = 0;
  let state = {
    revision: 0,
    options: [],
    reply: "",
    ready: false,
    reviewed: false,
    activeIndex: null,
    question: "",
  };
  const snapshot = () => copy(state);
  const respond = (reply) => {
    state.reply = reply;
    return snapshot();
  };
  const summary = () =>
    respond(
      [...state.options.map(formatOption), state.question].filter(Boolean).join("\n") ||
        "No items in your draft yet.",
    );
  const revise = (options, preferred = state.activeIndex) => {
    validateOptions(options);
    const batch = options.length - state.options.length > 1;
    const missing = options.findIndex(incomplete);
    const current = options[preferred] ? preferred : 0;
    let activeIndex = preferred != null || options.length === 1 ? current : null;
    if (batch || !options.length) activeIndex = null;
    if (missing >= 0) activeIndex = incomplete(options[current]) ? current : missing;
    const item = options[activeIndex ?? current];
    let question = nextQuestion(item, language);
    if (item && missing < 0 && reviewPrompts[language]) question = reviewPrompts[language];
    if (language === "en" && batch && options.every((o) => o.priceSen === null))
      question = "What are the prices? You can list them in this order or start with " + item.name + ".";
    if (language === "en" && item?.priceSen && !item.unit && !item.weightGrams && options.some((o) => o.unit))
      question = "And for " + item.name + ", what does " + money(item.priceSen) + " buy?";
    state = {
      revision: state.revision + 1,
      options,
      ready: options.length > 0 && missing < 0,
      reviewed: false,
      activeIndex,
      question,
    };
    helpAttempts = 0;
    if (batch && options.every((o) => o.priceSen === null && !o.unit && !o.weightGrams && !o.quantity))
      return respond(options.map((o, i) => (i + 1) + ". " + o.name).join("\n") + "\n" + question);
    if (state.ready || batch || activeIndex === null) return summary();
    if (current !== activeIndex)
      return respond(formatOption(options[current], current) + "\n" + question);
    return respond(question);
  };
  const edit = (index, changes) => {
    const original = state.options[index];
    const updated = { ...original, ...changes };
    if (changes.approximate === false) delete updated.approximate;
    if (JSON.stringify(updated) === JSON.stringify(original)) return summary();
    return revise(state.options.with(index, updated), index);
  };
  const clarify = (text = "", followUp) => {
    language = sellerLanguage(text, language);
    if (state.ready && isHelp(text)) return summary();
    if (state.ready)
      return respond(
        language === "zh"
          ? "想改哪款商品？告诉我名字和要改的地方就行。"
          : language === "ms"
            ? "Nak ubah yang mana? Beri nama produk dan apa yang nak diubah."
            : "Which item would you like to change? Tell me its name and what to change.",
      );
    const item = state.options[state.activeIndex];
    const one =
      /^(1|one|satu|一)[.!。！]?$/i.test(text.trim()) && item?.unit === null && item?.priceSen !== null;
    const askOne = one && state.question !== nextQuestion(item, language, 0, true);
    if (!askOne) helpAttempts++;
    state.question = followUp ?? nextQuestion(item, language, helpAttempts, askOne);
    return respond(state.question);
  };
  const local = (text) => {
    if (typeof text !== "string" || !text.trim() || text.length > MAX_TEXT)
      throw new TypeError("Invalid text");
    const input = text.trim();
    if (isConfirmation(input)) {
      if (state.reviewed) return respond("You’ve already confirmed this draft. Nothing was published.");
      return state.ready ? summary() : clarify(input);
    }
    if (/^(?:hello|hi|hey)[.!]?$/i.test(input))
      return state.options.length ? summary() : respond("Hi! What would you like to sell?");
    if (isHelp(input) || /^(?:\d+(?:\.\d+)?|one|satu|一)[.!。！]?$/i.test(input)) return clarify(input);
    if (
      /^(?:what is it again(?:[?,]? summary)?|(?:show (?:me )?(?:the )?)?(?:summary|recap|ringkasan|summarise|summarize))(?: for me)?[?.!]*$/i.test(
        input,
      )
    )
      return summary();
    language = sellerLanguage(input, language);
    if (!state.options.length || /^add\s+/i.test(input)) {
      const names = splitList(input.replace(/^add\s+/i, "").replace(/[.!]$/, ""));
      if (names.length > 1 && names.every((s) => /^[\p{L}][\p{L} '&-]*$/u.test(s)) &&
          !/\b(?:not|no|don't|bukan|cancel|rm|ringgit|please|instead|or)\b/i.test(input)) {
        const added = names.map((name) => ({ name, priceSen: null, unit: null, quantity: null }));
        return revise([...state.options, ...added], state.options.length);
      }
    }
    if (/^add\s+/i.test(input)) {
      const batch = parseOptions(input);
      if (batch) {
        return revise([...state.options, ...batch], state.options.length);
      }
    }
    const add = input.match(/^add\s+([\p{L}][\p{L} '&-]{0,118})[.!]?$/iu);
    if (
      add &&
      /\b(?:please|and|with|for|at|rm|price|box|pack|jar|jug|tong|tin|gram|pieces|pcs|not|don't|do not)\b/i.test(
        add[1],
      )
    )
      return null;
    if (add) {
      language = "en";
      if (state.options.length >= MAX_OPTIONS) return respond("Too many products to add.");
      return revise(
        [
          ...state.options,
          {
            name: add[1].trim().replace(/^(?:a|an|the)\s+/i, ""),
            priceSen: null,
            unit: null,
            quantity: null,
          },
        ],
        state.options.length,
      );
    }
    const namedPrice = input.match(/^update (.+) to RM\s*(\d+(?:\.\d{1,2})?)[.!]?$/i);
    if (namedPrice) {
      const matches = state.options.filter((o) => o.name.toLowerCase() === namedPrice[1].toLowerCase());
      if (matches.length !== 1) return clarify();
      return edit(state.options.indexOf(matches[0]), { priceSen: sen(namedPrice[2]) });
    }
    const negative = text
      .trim()
      .match(
        /^(?:bukan|not)\s+RM\s*(\d+(?:\.\d{1,2})?)\s*,\s*RM\s*(\d+(?:\.\d{1,2})?)$|^RM\s*(\d+(?:\.\d{1,2})?)\s+(?:bukan|not)\s+RM\s*(\d+(?:\.\d{1,2})?)$/i,
      );
    if (negative) {
      const from = sen(negative[1] ?? negative[4]);
      const to = sen(negative[2] ?? negative[3]);
      const matches = state.options.filter((o) => o.priceSen === from);
      if (matches.length !== 1) return clarify();
      return edit(state.options.indexOf(matches[0]), { priceSen: to });
    }
    const index = state.activeIndex;
    if (!state.options.length) return null;
    const target = state.options[index];
    const price = input.match(/^RM\s*(\d+(?:\.\d{1,2})?)[.!]?$|^(\d+(?:\.\d{1,2})?|ten)\s+ringgit[.!]?$/i);
    if (price) {
      if (!target) return clarify();
      const amount = price[1] ?? price[2];
      const priceSen = sen(amount.toLowerCase() === "ten" ? "10" : amount);
      if (target.priceSen && target.priceSen !== priceSen && state.options.some((o) => o.priceSen === null))
        return respond(`Which item is ${money(priceSen)}? I already have ${target.name} at ${money(target.priceSen)}.`);
      return edit(index, { priceSen });
    }
    if (/\bRM\s*\d/i.test(input)) {
      const updated = assignPrices(input, state);
      if (updated) {
        const changes = updated.filter((o, i) => o.priceSen !== state.options[i].priceSen);
        if (changes.length) revise(updated);
        if (language === "en" && !state.ready && changes.length > 1) {
          const prices = changes.map((o) => `${money(o.priceSen)} for ${o.name}`);
          return respond("Got it, " + new Intl.ListFormat("en").format(prices) + ".\n" + state.question);
        }
        return summary();
      }
      if ((input.match(/\bRM\s*\d/gi) ?? []).length > 1)
        return respond("Which price goes with each item? Please put a name next to each amount. I’ve left the prices as they were.");
    }
    const priced = input.match(/^RM\s*(\d+(?:\.\d{1,2})?)\s+(.+)$/i);
    const details = priced ? priced[2] : input;
    const alternatives = details.split(/\s+(?:or|atau)\s+/i);
    if (alternatives.length > 1 && alternatives.every(parsePortion)) {
      return respond("Which selling unit should I use? Choose one or list each with its own price.");
    }
    if (!target) return null;
    const combined = details.match(
      /^(?:(.+?)[,\s]+)?(\d+)\s*(?:g|grams?|克)[,\s]+(?:(around|about|approximately|lebih kurang)\s+)?(\d+)\s*(?:pieces?|pievces|pcs|biji|ketul|个)[.!]?$/i,
    );
    if (combined) {
      const container = combined[1] && parsePortion(combined[1]);
      if (combined[1] && (!container || container.quantity || container.weightGrams)) return null;
      if (container && target.unit && target.unit !== container.unit) return clarify();
      return edit(index, {
        ...container,
        ...(priced && { priceSen: sen(priced[1]) }),
        weightGrams: Number(combined[2]),
        quantity: Number(combined[4]),
        approximate: !!combined[3],
      });
    }
    const portion = parsePortion(details);
    if (portion) {
      if (target.unit && target.unit !== portion.unit) return clarify();
      return edit(index, {
        ...portion,
        ...(priced && { priceSen: sen(priced[1]) }),
        ...(portion.quantity !== undefined && { approximate: false }),
      });
    }
    if (
      /^(?:by weight|sold by weight|ikut berat|mengikut berat|按重量(?:卖|出售)?)[.!。！]?$/iu.test(input)
    ) {
      if (target.unit && target.unit !== "portion") return clarify();
      return edit(index, { unit: "portion" });
    }
    const weight = input.match(/^(\d+)\s*(?:g|grams?|克)[.!。！]?$/i);
    if (weight) return edit(index, { weightGrams: Number(weight[1]) });
    const count = input.match(
      /^(?:(around|about|approximately|approx\.?|lebih kurang|sekitar|大约|大約)\s*)?(\d+)\s*(pieces?|pcs|ketul|biji|个|個)[.!]?$/i,
    );
    if (count)
      return edit(index, {
        quantity: Number(count[2]),
        approximate: !!count[1],
        unit: target.unit ?? count[3].toLowerCase(),
      });
    const resolved = text
      .trim()
      .match(
        /^(?:RM\s*(\d+(?:\.\d{1,2})?)\s+(?:untuk|for)\s+)?(\d+|satu|one)\s+(ekor|ketul|biji|pieces?|pcs)$/i,
      );
    if (resolved) {
      const choices = state.options.filter(
        (o) =>
          (o.unit === null || o.quantity === null) &&
          (resolved[1] ? o.priceSen === sen(resolved[1]) : o === target),
      );
      if (choices.length !== 1) return respond("Which option? Include its price.");
      const selected = choices[0];
      const quantity = /satu|one/i.test(resolved[2]) ? 1 : Number(resolved[2]);
      return edit(state.options.indexOf(selected), {
        unit: selected.unit ?? resolved[3].toLowerCase(),
        quantity,
        approximate: false,
      });
    }
    return null;
  };
  return {
    view: snapshot,
    local,
    clarify,
    turn(text) {
      if (!state.options.length && typeof text === "string" && text.length <= MAX_TEXT) {
        language = sellerLanguage(text, language);
        text = text.trim().replace(/^(?:(?:I (?:(?:want|would like) to )?|I'd like to )?sell\s+|I(?:'m| am) selling\s+|(?:saya )?(?:nak |mahu )?jual\s+|我[想要]卖\s*)(?=\S)/i, "");
      }
      const recognized = local(text);
      if (recognized) return recognized;
      if (!state.options.length) {
        const options = parseOptions(text);
        if (options) {
          language = sellerLanguage(text, language);
          return revise(options);
        }
        const name = openingName(text);
        if (name) return revise([{ name, priceSen: null, unit: null, quantity: null }]);
      }
      return clarify(text);
    },
    replace(options, text = "", activeIndex) {
      validateOptions(options);
      if (text) language = sellerLanguage(text, language);
      return revise(
        options.map((o) => ({ ...o, name: o.name.trim(), unit: o.unit?.trim() ?? null })),
        activeIndex,
      );
    },
    review(revision) {
      if (!Number.isSafeInteger(revision) || revision !== state.revision || !state.ready)
        throw new Error("Current complete options must be reviewed");
      state = {
        ...state,
        revision: state.revision + 1,
        ready: true,
        reviewed: true,
        question: "",
        reply:
          language === "ms"
            ? "Draf disahkan untuk demo ini. Tiada produk diterbitkan."
            : language === "zh"
              ? "草稿已确认。商品还没有发布。"
              : "Draft confirmed for this demo. Nothing was published.",
      };
      return snapshot();
    },
    reset() {
      language = "en";
      state = {
        revision: state.revision + 1,
        options: [],
        reply: "",
        ready: false,
        reviewed: false,
        activeIndex: null,
        question: "",
      };
      return snapshot();
    },
  };
}

export { formatOption };
