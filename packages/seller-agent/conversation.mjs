import { candidates, isQuestion, nameKey, sen, uncertain } from "./references.mjs";
import { readPrices, hasBundlePrice, isOtherPrice, samePriceBasis } from "./money.mjs";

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
  const requested = text.match(/(?:in|dalam|用)\s*(Bahasa (?:Melayu|Malaysia)|Malay|中文|Chinese|华语|華語|English|英文)/i);
  if (requested) return /Malay|Bahasa/i.test(requested[1]) ? "ms" : /English|英文/i.test(requested[1]) ? "en" : "zh";
  if (/\b(yang|nak|tukar|naik|jadi|jadikan|ke|kan|jual|bukan|untuk|satu|ekor|ketul|harga|berapa|ayam|kotak|ringkasan|ringkaskan|faham|jelas|berat|kalau)\b/i.test(text))
    return "ms";
  if (/第|吗|嗎|改|卖|多少|[几幾][块塊元]|对吧|對吧|不明白|明白|不懂|怎么|怎麼|什麼|什么|按重量|总结|總結|摘要|[克罐包盒袋桶斤]$/.test(text)) return "zh";
  if (/^(?:add|update)\b|understand|confused|explain|do you mean|by weight/i.test(text)) return "en";
  return current;
}

function isRecap(text) {
  return /^(?:what is it again(?:[?,]? summary)?|(?:(?:please |tolong )?(?:show (?:me )?(?:the )?)?(?:summary|recap|ringkasan|ringkaskan|summarise|summarize)(?: (?:in|dalam) (?:Malay|English|Chinese|Bahasa Melayu|Bahasa Malaysia))?)|(?:请|請)?(?:用(?:中文|华语|華語|英文))?(?:总结|總結|摘要)(?:一下)?)(?: for me)?[?？.!。！]*$/iu.test(text);
}

function priceChangeSubject(text) {
  const match = text.match(/^(.+?)\s*(?:tukar harga|ubah harga|改价|改價)[.!。！]?$/iu) ??
    text.match(/^(?:(?:please|tolong)\s+)?(?:tukar harga|ubah harga|(?:change|update) (?:the )?price (?:of|for))\s+(.+?)[.!。！]?$/iu) ??
    text.match(/^(?:please\s+)?(?:change|update)\s+(.+?)['’]s\s+price[.!]?$/iu);
  return match?.[1].trim();
}

function oldAndNewPrice(input) {
  const oldFirst = input.match(/^(?:bukan|not)\s+RM\s*(\d+(?:\.\d{1,2})?)\s*,\s*RM\s*(\d+(?:\.\d{1,2})?)[.!。！]?$/i);
  if (oldFirst) return [sen(oldFirst[1]), sen(oldFirst[2])];
  const newFirst = input.match(/^RM\s*(\d+(?:\.\d{1,2})?)\s+(?:bukan|not)\s+RM\s*(\d+(?:\.\d{1,2})?)[.!。！]?$/i);
  return newFirst ? [sen(newFirst[2]), sen(newFirst[1])] : null;
}

// Keep a named product when only its replacement price was unclear.
function namedPriceTarget(text, context) {
  if (isQuestion(text) || uncertain(text) || !/\b(?:price|harga|ringgit|RM\s*\d)|价格|價格|令吉/iu.test(text)) return null;
  if (!/\b(?:change|update|set|tukar|ubah|jadi|naik|turun)\b|改/iu.test(text)) return null;
  const target = context.options.flatMap(({ name }, index) => {
    const words = nameKey(name).split(" ");
    const found = [nameKey(name), words[0]].some(ref =>
      new RegExp(`(?<![a-z0-9])${RegExp.escape(ref)}(?![a-z0-9])`, "iu").test(nameKey(text)));
    return found ? [index] : [];
  });
  return target.length === 1 ? target[0] : null;
}

export const isConfirmation = (text) =>
  /^(?:yes(?:,? (?:please|confirm))?|confirm(?:ed)?|ya|betul|sah|sahkan|是的|确认|確認)[.!。！]?$/iu.test(text.trim());

export const isHelp = (text) =>
  /^(?:(?:i )?(?:don['’]?t|do not) (?:understand|get it)|i(?:['’]m| am) confused|(?:can you |please )?explain|what do you mean|help|huh|(?:saya )?(?:tak|tidak) (?:faham|jelas)|(?:我)?(?:不(?:太)?明白|不懂)|什么意思|什麼意思)[.!?。！？]*$/iu.test(
    text.trim(),
  );

const money = (priceSen) => `RM${(priceSen / 100).toFixed(2)}`;

const unitNames = {
  box: ["kotak", "盒"], kotak: ["kotak", "盒"], "盒": ["kotak", "盒"],
  pack: ["pek", "包"], pek: ["pek", "包"], "包": ["pek", "包"],
  bag: ["beg", "袋"], "袋": ["beg", "袋"], tin: ["tin", "罐"], jar: ["balang", "罐"], "罐": ["tin", "罐"],
  jug: ["jag", "壶"], tong: ["tong", "桶"], "桶": ["tong", "桶"], cup: ["cawan", "杯"], "杯": ["cawan", "杯"],
  loaf: ["buku", "条"], ekor: ["ekor", "只"], ketul: ["ketul", "块"], biji: ["biji", "个"],
  pieces: ["biji", "个"], piece: ["biji", "个"], pcs: ["biji", "个"], "个": ["biji", "个"],
};
function unitName(unit, language) {
  return unitNames[unit]?.[language === "ms" ? 0 : 1] ?? unit;
}

function formatOption(option, index, language = "en") {
  if (language === "ms" || language === "zh") {
    const ms = language === "ms";
    const { priceSen, quantity, weightGrams, approximate, unit } = option;
    const parts = [priceSen === null ? (ms ? "harga belum ditetapkan" : "未定价") : money(priceSen)];
    if (unit === "portion" && weightGrams) parts.push(ms ? `untuk ${weightGrams} g` : `每${weightGrams}克`);
    else {
      if (unit) parts.push(ms ? `satu ${unitName(unit, language)}` : `每${unitName(unit, language)}`);
      if (weightGrams) parts.push(ms ? `${weightGrams} g` : `${weightGrams}克`);
    }
    if (quantity) parts.push(ms ? `${approximate ? "lebih kurang " : ""}${quantity} biji` : `${approximate ? "约" : ""}${quantity}个`);
    return `${index + 1}. ${option.name} — ${parts.join(" · ")}`;
  }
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

// Keep the surrounding clause intact: only verified money spans become RM literals.
function localPriceText(text, prices = readPrices(text)) {
  let result = "", end = 0;
  for (const price of prices) {
    const prefix = text.slice(end, price.start);
    if (/\bRM\s*\d/i.test(prefix)) return null;
    result += prefix + (/\p{Script=Han}$/u.test(prefix) ? " " : "") + money(price.sen);
    end = price.end;
  }
  const tail = text.slice(end);
  return /\bRM\s*\d/i.test(tail) ? null : result + tail;
}
// An unnamed list follows the displayed order. Otherwise only the first
// price can be unnamed. Resolve named prices before looking for its target.
function assignPrices(text, context) {
  const { options, activeIndex } = context;
  text = text.replace(/,\s*(?=jadikan\b|make it\b)/gi, " ");
  const prices = splitList(text.replace(/[.!。！]$/, "").replace(/[，、]|(?<=\d)\s*和\s*/gu, ", ")).map((part) =>
    part.match(/^(?:(.+?)\s+)?RM\s*(\d+(?:\.\d{1,2})?)(?:\s+(?:for|untuk)\s+(.+))?$/i),
  );
  if (prices.some((p) => !p || (p[1] && p[3]))) return null;
  const missing = options.filter((o) => o.priceSen === null);
  const ordered = prices.every((p) => !p[1] && !p[3]);
  if (ordered && (missing.length !== prices.length || missing[0] !== options[activeIndex])) return null;
  const updates = new Map();
  let ambiguous;
  for (const [i, [, before, amount, after]] of prices.entries()) {
    const name = before?.replace(/^(?:please\s+|tolong\s+)?(?:change|set|make|tukar)\s+/i, "")
      .replace(/(?:\s+(?:naik ke|turun ke|tukar (?:ke|jadi|kepada)|jadi|jadikan|to|make it)|\s*(?:改成|改到|改为|改為))$/i, "") ?? after;
    if (!ordered && !name && i === 0) continue;
    let item = ordered ? missing[i] : null;
    if (name) {
      const matches = candidates(name, context).map(i => options[i]);
      if (matches.length > 1 && !ambiguous) {
        ambiguous = { choices: matches.map(o => options.indexOf(o)), proposed: sen(amount) };
        continue;
      }
      if (matches.length !== 1) return null;
      [item] = matches;
    }
    if (!item || updates.has(item)) return null;
    updates.set(item, sen(amount));
  }
  if (updates.size + Number(!!ambiguous) < prices.length) {
    const active = options[activeIndex];
    const remaining = missing.filter((o) => !updates.has(o));
    const item = active?.priceSen === null ? active : remaining.length === 1 ? remaining[0] : null;
    if (!item || updates.has(item)) return null;
    updates.set(item, sen(prices[0][2]));
  }
  const updated = options.map(o => updates.has(o) ? { ...o, priceSen: updates.get(o) } : o);
  if (ambiguous) {
    if (ambiguous.choices.some(i => updates.has(options[i])) ||
        !(ambiguous.proposed > 0 && ambiguous.proposed <= MAX_PRICE)) return null;
    validateOptions(updated);
  }
  return { updated, ambiguous };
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
  // Kept outside editable options so neither model context nor text extraction can supply a cover.
  const covers = new Map();
  let lastEdit = [];
  let pending = null;
  let questionId = 0;
  const snapshot = () => ({
    ...copy(state),
    options: state.options.map((option, i) => covers.has(i) ? { ...option, coverPhoto: { ...covers.get(i) } } : { ...option }),
    language,
    question: pending?.question ?? state.question,
    pendingEdit: !!pending,
    questionId: pending ? questionId : null,
  });
  const context = () => {
    const item = state.options[state.activeIndex];
    const pendingField = pending?.kind === "amount" ? "priceSen" : pending ? "priceChoice" : state.ready ? null : !item ? "name" :
      !item.priceSen ? "priceSen" : !item.unit ? "unit" : item.unit === "portion" ? "weightGrams" : "size";
    return { revision: state.revision, options: copy(state).options, activeIndex: pending?.kind === "amount" ? pending.index : state.activeIndex,
      question: pending?.question ?? state.reply.split("\n").at(-1), pendingField, language,
      lastEdit: structuredClone(lastEdit) };
  };
  const respond = (reply) => {
    state.reply = reply;
    return snapshot();
  };
  const summary = () =>
    respond(
      [...state.options.map((item, i) => formatOption(item, i, language)), pending?.question ?? state.question].filter(Boolean).join("\n") ||
        "No items in your draft yet.",
    );
  const revise = (options, preferred = state.activeIndex) => {
    validateOptions(options);
    for (const index of covers.keys()) if (options[index]?.name !== state.options[index]?.name) covers.delete(index);
    pending = null;
    lastEdit = options.flatMap((item, target) => {
      const old = state.options[target];
      const fields = Object.keys({ ...old, ...item }).filter(key => item[key] !== old?.[key]);
      return fields.length ? [{ target, fields }] : [];
    });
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
      return respond(formatOption(options[current], current, language) + "\n" + question);
    return respond(question);
  };
  const edit = (index, changes) => {
    const original = state.options[index];
    const updated = { ...original, ...changes };
    if (changes.approximate === false) delete updated.approximate;
    if (JSON.stringify(updated) === JSON.stringify(original)) return summary();
    return revise(state.options.with(index, updated), index);
  };
  const say = (en, ms, zh) => ({ en, ms, zh })[language];
  const amountQuestion = (index) => {
    const { name } = state.options[index];
    return say(`What's the new price for ${name}?`, `Nak tukar harga ${name} jadi berapa?`, `${name} 的新价格是多少？`);
  };
  const askAmount = (index) => {
    const question = amountQuestion(index);
    pending = { kind: "amount", index, question };
    questionId++;
    return respond(question);
  };
  const askBundle = (subject) => {
    const matches = candidates(subject.replace(/\s*(?:[:：]|\bis|\bjadi)$/iu, "").trim(), context());
    const name = matches.length === 1 ? state.options[matches[0]].name : null;
    const question = say(`Is that a separate bundle offer${name ? " for " + name : ""}? To change a single item's price, give its name and price per unit.`,
      `Nak jual ${name ?? "produk ini"} sebagai set berasingan? Kalau nak ubah harga seunit, beri nama produk dan harga seunit.`,
      `${name ?? "这款商品"} 是单独的组合价吗？要改单件价格，请说商品名和单价。`);
    pending = { kind: "bundle", question };
    questionId++;
    return respond(question);
  };
  const pricePerUnit = (input) => {
    const single = input.match(/^(.+?)\s*RM(\d+(?:\.\d{1,2})?)\s*(?:(?:per|for (?:one|a)|untuk satu)\s+|每|se)([\p{L}]+|\d+\s*g(?:rams?)?)[.!。！]?$/iu);
    const matches = single && candidates(single[1].trim(), context());
    if (matches?.length !== 1) return null;
    const index = matches[0], item = state.options[index], unit = single[3].toLowerCase();
    if (!item.unit || !samePriceBasis(input, item)) return null;
    const known = [item.unit, unitName(item.unit, "ms"), unitName(item.unit, "zh")];
    if (!known.includes(unit) && !(item.unit === "portion" && item.weightGrams === parseInt(unit, 10))) return null;
    pending = null;
    return edit(index, { priceSen: sen(single[2]) });
  };
  const priceQuestion = (index, proposed) => {
    if (proposed != null && (!Number.isSafeInteger(proposed) || proposed < 1 || proposed > MAX_PRICE))
      return clarify();
    pending = null;
    const { name, priceSen, unit, weightGrams } = state.options[index];
    const basis = unit === "portion" ? weightGrams && weightGrams + " g" : unit;
    const per = !basis ? "" : say(" per " + basis,
      basis === "box" || basis === "kotak" ? " sekotak" : " untuk satu " + basis,
      " / " + unitName(basis, "zh"));
    const price = priceSen === null ? say("unset", "belum ditetapkan", "还没定") : money(priceSen) + per;
    const answer = say(`The current price for ${name} is ${price}.`,
      `Harga ${name} sekarang ${price}.`, `${name} 现在的价格是 ${price}。`);
    if (!proposed || proposed === priceSen) return respond(answer);
    const amount = money(proposed);
    const question = say(`Change ${name} to ${amount}?`, `Nak tukar harga ${name} ke ${amount}?`,
      `要把 ${name} 改成 ${amount} 吗？`);
    questionId++;
    pending = { index, proposed, question };
    return respond(answer + "\n" + question);
  };
  const chooseItem = (choices, proposed, readOnly, updated) => {
    const names = choices.map(i => (i + 1) + ". " + state.options[i].name).join(" / ");
    const amount = proposed ? money(proposed) + " — " : "";
    const question = amount + say("Which item do you mean? ", "Maksudnya yang mana? ", "你指哪一款？") + names;
    questionId++;
    pending = { choices, proposed, readOnly, updated, question };
    return respond(question);
  };
  const clarify = (text = "", followUp) => {
    language = sellerLanguage(text, language);
    if (pending) return respond(pending.question);
    if (state.ready && isHelp(text)) return summary();
    const priceTarget = namedPriceTarget(text, context());
    if (priceTarget !== null) return askAmount(priceTarget);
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
  const local = (text, online = false) => {
    if (typeof text !== "string" || !text.trim() || text.length > MAX_TEXT)
      throw new TypeError("Invalid text");
    const raw = text.trim();
    const previousLanguage = language;
    language = sellerLanguage(raw, language);
    if (language !== previousLanguage && !state.reviewed) {
      const item = state.options[state.activeIndex ?? 0];
      state.question = state.ready && reviewPrompts[language] ? reviewPrompts[language] : nextQuestion(item, language);
      if (pending?.kind === "amount") pending.question = amountQuestion(pending.index);
    }
    if (isRecap(raw)) return summary();
    const rename = /^rename to (.+)$/iu.exec(raw);
    if (rename) {
      if (pending) return respond(pending.question);
      if (state.options.length !== 1) return respond("Renaming needs a single product in the chat draft.");
      const name = rename[1].trim();
      if (!validLabel(name, 120) || isQuestion(raw)) return respond("Send Rename to followed by the exact product name.");
      return edit(0, { name });
    }
    const prices = readPrices(raw);
    if (prices.length && hasBundlePrice(raw)) return askBundle(prices.length === 1 ? raw.slice(0, prices[0].start) : "");
    if (prices.length && isOtherPrice(raw)) return clarify(raw);
    const input = localPriceText(raw, prices);
    if (input === null) return online ? null : clarify(raw);
    if (pending && isConfirmation(input)) {
      if (pending.proposed == null || pending.index === undefined) return respond(pending.question);
      return edit(pending.index, { priceSen: pending.proposed });
    }
    if (isConfirmation(input)) {
      if (state.reviewed) return respond("You’ve already confirmed this draft. Nothing was published.");
      return state.ready ? summary() : clarify(input);
    }
    if (/^(?:hello|hi|hey)[.!]?$/i.test(input))
      return state.options.length ? summary() : respond("Hi! What would you like to sell?");
    if (isHelp(input) || (!pending?.choices && /^(?:\d+(?:\.\d+)?|one|satu|一)[.!。！]?$/i.test(input))) return clarify(input);
    if (pending) {
      if (/^(?:no(?:[, ]+thanks)?|cancel|don['’]?t change(?: it)?|tak(?: nak)?|tidak(?: mahu)?|batal|jangan (?:tukar|ubah)|不要(?:改)?|不用(?:了)?|取消)[.!。！]?$/iu.test(input)) {
        pending = null;
        return summary();
      }
      if (pending.choices) {
        const match = candidates(/^\d+$/.test(input) ? "#" + input : input, context());
        if (match.length === 1 && pending.choices.includes(match[0])) {
          const { proposed, readOnly, updated } = pending;
          pending = null;
          if (updated) {
            updated[match[0]] = { ...updated[match[0]], priceSen: proposed };
            if (updated.some((item, i) => item.priceSen !== state.options[i].priceSen))
              revise(updated);
            return summary();
          }
          if (readOnly === "amount") return askAmount(match[0]);
          return readOnly ? priceQuestion(match[0], proposed) : edit(match[0], { priceSen: proposed });
        }
      }
      const amount = input.match(/^RM(\d+(?:\.\d{1,2})?)[.!。！]?$/i);
      if (amount && pending.kind === "amount") {
        const index = pending.index;
        pending = null;
        return edit(index, { priceSen: sen(amount[1]) });
      }
      if (pending.kind === "amount" && !priceChangeSubject(input)) {
        const { index, question } = pending;
        const correction = oldAndNewPrice(input);
        if (correction) {
          if (state.options[index].priceSen !== correction[0]) return respond(question);
          pending = null;
          return edit(index, { priceSen: correction[1] });
        }
        if (uncertain(input) || isQuestion(input)) return respond(question);
        const batch = prices.length && assignPrices(input, context());
        if (batch && !batch.ambiguous && batch.updated[index].priceSen !== state.options[index].priceSen &&
            batch.updated.every((o, i) => i === index || o.priceSen === state.options[i].priceSen)) {
          pending = null;
          return edit(index, { priceSen: batch.updated[index].priceSen });
        }
        return online ? null : respond(question);
      }
      if (pending.kind === "bundle" && !/^add\s/i.test(input)) {
        return pricePerUnit(input) ?? respond(pending.question);
      }
      if (!prices.length && !/^add\s/i.test(input) && !isQuestion(input) && !priceChangeSubject(input)) return respond(pending.question);
      // Only a successful new question or edit supersedes this one. Extraction
      // may still need both its target and its original question ID.
    }
    const inquiry = isQuestion(input);
    const hypothetical = /^(?:if\s+|kalau\s+|i wonder whether\s+|如果)/iu.test(input);
    const ref = input.match(/^(?:(?:is|if|kalau|i wonder whether|berapa harga|harga|how much is)\s+|如果\s*)?(.+?)\s*(?:,?\s+(?:jadikan|jadi|to|is))?\s*RM\s*(\d+(?:\.\d{1,2})?)(?:[,，]?\s*(?:ke|kan|right|吗|嗎|对吧|對吧))?[?？.!。！]*$/iu);
    const query = inquiry && (input.match(/^(?:berapa harga|how much is|what is the price of)\s+(.+?)[?？]*$/iu) ??
      input.match(/^(.+?)\s*(?:卖|賣)?(?:多少(?:钱|錢|令吉)|[几幾](?:块|塊|元)(?:钱|錢)?)[?？。]*$/u));
    if ((ref || query) && !uncertain(input)) {
      const matches = candidates((ref || query)[1], context());
      const proposed = ref ? sen(ref[2]) : null;
      if (matches.length === 1 && inquiry) return priceQuestion(matches[0], hypothetical ? null : proposed);
      if (matches.length === 1 && ref && !/\sRM/i.test(input))
        return edit(matches[0], { priceSen: proposed });
      if (matches.length > 1 && (!ref || (proposed > 0 && proposed <= MAX_PRICE))) {
        return chooseItem(matches, hypothetical ? null : proposed, inquiry);
      }
    }
    if (inquiry) return online ? null : clarify(input);
    const pricedUnit = prices.length && !uncertain(input) && pricePerUnit(input);
    if (pricedUnit) return pricedUnit;
    const changePrice = priceChangeSubject(input);
    if (changePrice && !uncertain(input)) {
      const matches = candidates(changePrice, context());
      if (matches.length === 1) return askAmount(matches[0]);
      if (matches.length > 1) return chooseItem(matches, null, "amount");
    }
    const samePrice = input.match(/^(.+?)(?: tu)?\s+(\d+)\s*(?:g|grams?|克)[,\s，]+(?:harga sama|same price|价格不变)[.!。！]?$/iu);
    if (samePrice) {
      const matches = candidates(samePrice[1], context());
      return matches.length === 1 ? edit(matches[0], { weightGrams: Number(samePrice[2]) }) : clarify(input);
    }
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
    const namedCorrection = input.match(/^(.+?)\s+(?:not|bukan)\s+RM\s*(\d+(?:\.\d{1,2})?)\s*,\s*RM\s*(\d+(?:\.\d{1,2})?)[.!]?$/i);
    if (namedCorrection) {
      const matches = candidates(namedCorrection[1], context());
      if (matches.length !== 1 || state.options[matches[0]].priceSen !== sen(namedCorrection[2])) return clarify(input);
      return edit(matches[0], { priceSen: sen(namedCorrection[3]) });
    }
    const negative = oldAndNewPrice(input);
    if (negative) {
      const [from, to] = negative;
      const matches = state.options.filter((o) => o.priceSen === from);
      if (matches.length !== 1) return clarify();
      return edit(state.options.indexOf(matches[0]), { priceSen: to });
    }
    const index = state.activeIndex;
    if (!state.options.length) return null;
    const target = state.options[index];
    const price = input.match(/^RM\s*(\d+(?:\.\d{1,2})?)[.!。！]?$/i);
    if (price) {
      if (!target) return clarify();
      const priceSen = sen(price[1]);
      if (target.priceSen && target.priceSen !== priceSen && state.options.some((o) => o.priceSen === null))
        return respond(`Which item is ${money(priceSen)}? I already have ${target.name} at ${money(target.priceSen)}.`);
      if (target.priceSen && target.priceSen !== priceSen) return priceQuestion(index, priceSen);
      return edit(index, { priceSen });
    }
    if (/\bRM\s*\d/i.test(input)) {
      const { updated, ambiguous } = assignPrices(input, context()) ?? {};
      if (ambiguous) return chooseItem(ambiguous.choices, ambiguous.proposed, false, updated);
      if (updated) {
        const changes = updated.filter((o, i) => o.priceSen !== state.options[i].priceSen);
        if (changes.length) revise(updated);
        if (language === "en" && !state.ready && changes.length > 1) {
          const prices = changes.map((o) => `${money(o.priceSen)} for ${o.name}`);
          return respond("Got it, " + new Intl.ListFormat("en").format(prices) + ".\n" + state.question);
        }
        return summary();
      }
      if ((input.match(/\bRM\s*\d/gi) ?? []).length > 1) {
        if (online && !/^RM\s*\d/i.test(input)) return null;
        return respond(say("Which price goes with each item? Please put a name next to each amount.",
          "Harga mana untuk produk mana? Tulis nama sebelah setiap harga.", "每款多少钱？请在价格旁写上商品名。"));
      }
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
    const resolved = input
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
    context,
    setCover(revision, index, name, cover) {
      if (state.revision !== revision || state.options[index]?.name !== name) throw new Error("Draft changed");
      if (cover) covers.set(index, { ...cover });
      else covers.delete(index);
      state.revision++;
      if (state.reviewed) state.question = reviewPrompts[language] ?? nextQuestion(state.options[index], language);
      state.reviewed = false;
      return summary();
    },
    askAmount,
    priceQuestion,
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
        const interpreted = localPriceText(text);
        const options = interpreted === null ? null : parseOptions(interpreted);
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
      const result = revise(
        options.map((o) => ({ ...o, name: o.name.trim(), unit: o.unit?.trim() ?? null })),
        activeIndex,
      );
      if (!text) lastEdit = [];
      return result;
    },
    review(revision) {
      if (!Number.isSafeInteger(revision) || revision !== state.revision || !state.ready || pending || state.reviewed)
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
      covers.clear();
      lastEdit = [];
      pending = null;
      helpAttempts = 0;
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
