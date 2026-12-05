// Spoken amounts under 100, plus decimal notation. Unknown number phrases stay unresolved.
const amounts = new Map();
const en = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const ms = "kosong satu dua tiga empat lima enam tujuh lapan sembilan sepuluh sebelas".split(" ");
const tens = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const zh = "零一二三四五六七八九";
for (let n = 0; n < 100; n++) {
  const decade = Math.floor(n / 10), digit = n % 10;
  const english = en[n] ?? tens[decade - 2] + (digit ? " " + en[digit] : "");
  const malay = ms[n] ?? (n < 20 ? ms[digit] + " belas" : ms[decade] + " puluh" + (digit ? " " + ms[digit] : ""));
  const chinese = n < 10 ? zh[n] : (decade > 1 ? zh[decade] : "") + "十" + (digit ? zh[digit] : "");
  for (const phrase of [english, malay, chinese]) amounts.set(phrase, n);
}
amounts.set("两", 2);
amounts.set("兩", 2);

const wordParts = [...new Set([...amounts.keys()].flatMap(key => key.split(" ")))].filter(word => /^[a-z]+$/.test(word));
// Include unsupported scales so an invalid phrase cannot be read as its last two digits.
const word = "(?:" + [...wordParts, "hundred", "thousand", "million", "ratus", "ribu", "juta", "seratus", "seribu", "belas", "puluh", "half", "setengah"].join("|") + ")";
const chineseNumber = "[〇零一二两兩三四五六七八九十百千万萬亿億点點半廿卅壹贰貳叁參肆伍陆陸柒捌玖拾佰仟]+";
const digits = "\\d+(?:[.,]\\d+)*";
const numeral = `(?:${digits}|${chineseNumber}|(?<![a-z])${word}(?:[ -]+${word})*)`;
const beforeCurrency = new RegExp(`(${numeral})\\s*$`, "iu");
const afterCurrency = new RegExp(`^\\s*(${numeral})`, "iu");
const earlierNumber = new RegExp(`(?:\\b${word}|\\d)\\s+(?:(?:and|dan)\\s+)?$`, "i");
const rangeStart = new RegExp(`(?:${numeral})\\s*(?:to|through|or|hingga|sampai|atau|至|到|至於)\\s*$`, "iu");
const rangeEnd = new RegExp(`^\\s*(?:to|through|or|hingga|sampai|atau|[-–—]|至|到)\\s*(?:${numeral}|rm\\b)`, "iu");
const unfinished = new RegExp(`^\\s*(?:(?:and|dan)\\s+)?(?:${numeral})[.!?。！]?$`, "iu");
const marker = /(?<![a-z])rm(?=\s|\d|[.,+−-]|$)|\b(?:ringgit|sen|cents?)\b|令吉|林吉特|块钱?|塊錢?|仙/giu;

export const mentionsMoney = text => text.search(marker) !== -1;

function amountInSen(raw, minor) {
  if (/^\d/.test(raw)) {
    if (!/^\d+(?:\.\d{1,2})?$/.test(raw) || (minor && raw.includes("."))) return null;
    const [whole, cents = ""] = raw.split(".");
    return minor ? Number(whole) : Number(whole) * 100 + Number(cents.padEnd(2, "0"));
  }
  const number = amounts.get(raw.toLowerCase().replace(/[ -]+/g, " "));
  return number === undefined ? null : number * (minor ? 1 : 100);
}

const maxSen = 100_000_000;

export function readPrices(text) {
  const prices = [];
  let previousMinor = false;
  for (const currency of text.matchAll(marker)) {
    const prefix = currency[0].toLowerCase() === "rm";
    const minor = /^(?:sen|cents?|仙)$/i.test(currency[0]);
    const left = text.slice(0, currency.index), after = currency.index + currency[0].length;
    const match = prefix ? text.slice(after).match(afterCurrency) : left.match(beforeCurrency);
    if (!match) return [];
    const start = prefix ? currency.index : match.index;
    const end = prefix ? after + match[0].length : after;
    const raw = match[1];
    const last = prices.at(-1);
    if (last && start < last.end) return [];
    const head = text.slice(last?.end ?? 0, start), tail = text.slice(end);
    if (/[-+−]\s*$|\b(?:minus|negative|negatif|point|decimal|perpuluhan|titik|about|approx|approximately|anggaran)\s*$|[负負]$/iu.test(head) ||
        rangeStart.test(head) ||
        (!prefix && (/\d[.,]?\s*$|[.,]$/.test(head) || earlierNumber.test(head))) ||
        (prefix && /^[\dA-Za-z]|^[.,]\d|^[-–/]\s*\d/.test(tail))) return [];
    const sen = amountInSen(raw, minor);
    if (sen === null || sen > maxSen || (minor && sen >= 100)) return [];
    if (minor && last && !previousMinor && /^\s*(?:(?:and|dan)\s*)?$/i.test(text.slice(last.end, start))) {
      if (last.sen % 100 !== 0) return [];
      last.sen += sen;
      last.end = end;
    } else {
      prices.push({ sen, start, end });
    }
    previousMinor = minor;
  }
  // Reject incomplete fractional or ranged expressions, including "twenty ringgit fifty".
  for (const [i, price] of prices.entries()) {
    const rest = text.slice(price.end, prices[i + 1]?.start ?? text.length);
    if (/^\s*(?:(?:and|dan)\s+)?(?:half|setengah|separuh|point|perpuluhan)\b|^[半点點]/iu.test(rest) ||
        rangeEnd.test(rest) || /^(?:\s*[-–—]\s*[a-z]|\s*(?:ish|or so|lebih kurang)\b|左右|上下|[.,]\s*\d)/iu.test(rest) ||
        (/^[零〇一二三四五六七八九十]/u.test(rest) && !/^一[盒包袋罐桶杯份]/u.test(rest)) ||
        (i === prices.length - 1 && unfinished.test(rest)))
      return [];
  }
  return prices.every(price => price.sen > 0 && price.sen <= maxSen) ? prices : [];
}

// A price for another point in time or a cost paid by the seller cannot set today's listing.
export function isOtherPrice(text) {
  return /\b(?:delivery fee|shipping|postage|(?:ingredient|production|making) costs?|costs? me|cost to (?:make|produce)|old price|previous(?:ly)?|used to (?:be|cost|sell)|yesterday|semalam|kelmarin|last (?:week|month|year)|was selling for|(?:price|it) was|kos (?:penghantaran|bahan|buat)|ongkir|harga (?:lama|dulu|asal)|(?:minggu|bulan|tahun) (?:lepas|lalu)|modal)\b|运费|運費|成本|原价|原價|之前|昨天|以前|上星期|上周|上週/iu.test(text);
}

const unitAliases = [
  ["box", "kotak", "盒"], ["bag", "袋"], ["pack", "pek", "bungkus", "包"], ["cup", "杯"],
  ["piece", "pcs", "pc", "biji", "ketul", "片", "件", "个", "個", "粒"], ["kg", "kilo", "kilogram", "公斤"],
  ["loaf"], ["jar", "balang"], ["tin", "罐"], ["tong", "桶"], ["jug"], ["bottle", "botol", "瓶"],
];
const shortScope = new RegExp(`(?:\\b(?:a|one|satu)\\s+|\\bse|/\\s*)(${unitAliases.flat().join("|")})(?![a-z])`, "iu");

export function samePriceBasis(text, item) {
  const scope = text.match(/\b(?:per|each|for (?:a|one)|setiap)\s+([a-z]+|\d+\s*g(?:rams?)?\b)|每(?:一)?(公斤|[盒袋包罐杯桶件个個克斤片粒瓶])/iu);
  const term = (scope?.[1] ?? scope?.[2] ?? text.match(shortScope)?.[1])?.toLowerCase();
  if (!term) return true;
  if (item.unit === "portion")
    return /^\d+\s*g(?:rams?)?$/i.test(term) && Number.parseInt(term) === item.weightGrams;
  return term === item.unit || unitAliases.some(group => group.includes(term) && group.includes(item.unit));
}

// An extractor can propose an amount; the surrounding clause must actually set a selling price.
const declarations = [
  /^(?:(?:please|tolong) )?(?:(?:set|make|change|update|price|sell|tukar|ubah|jual|letak) (?:the )?)?ITEM (?:price |harga )?(?:(?:to|at|is|sells for|costs|jadi|jadikan|naik ke|turun ke|letak|pula|tukar ke) )?PRICE$/i,
  /^(?:the )?(?:selling |sale )?price (?:i want )?(?:for|of) ITEM (?:is |to )?PRICE$/i,
  /^(?:i (?:want to sell|sell|am selling)|i'm selling|saya jual|offer|add) (?:the )?ITEM (?:at |for )?PRICE$/i,
  /^(?:for|untuk) ITEM (?:the |saya )?(?:selling price|price|harga)(?: (?:is|sekarang|baru|yang saya (?:nak|mahu)(?: sekarang)?))? PRICE$/i,
  /^(?:harga|harga jualan) ITEM (?:sekarang |jadi |ialah )?PRICE$/i,
  /^(?:请|請|把|将|將)?ITEM(?:的)?(?:售价|售價|价格|價格|卖价|賣價)?(?:改成|改到|改为|改為|调整到|調整到|卖|賣|是)?PRICE$/u,
];
export function setsSellingPrice(text, price, reference, pending = false) {
  if (/\b(?:ITEM|PRICE)\b/.test(text)) return false;
  let frame = text.slice(0, price.start) + " PRICE " + text.slice(price.end);
  if (reference) frame = frame.replace(new RegExp(RegExp.escape(reference), "iu"), " ITEM ");
  frame = frame.trim().replace(/[,:，：]/gu, " ").replace(/[.!。！]+$/u, "")
    .replace(/\s+/gu, " ").trim()
    .replace(/ (?:please|dulu|ya|谢谢|謝謝)$/iu, "")
    .replace(/ (?:per|each|for (?:a|one)|setiap) [a-z]+(?: of \d+)?$/iu, "");
  if (!reference && /^(?:make|set|change) (?:that|it|this)(?: one)? (?:to )?PRICE$/iu.test(frame)) return true;
  if (pending && /^(?:(?:i want|make it|let.s say|letak|saya nak|jadikan|harga baru) )?PRICE$/iu.test(frame)) return true;
  return declarations.some(pattern => pattern.test(frame) || pattern.test(frame.replaceAll(" ", "")));
}

// A container count describes the scope of an offer. "Per box of 8" describes its contents.
const packs = "(?:box(?:es)?|packs?|packets?|bags?|tins?|jars?|jugs?|bottles?|sets?|cartons?|kotak|pek|bungkus|bungkusan|balang|botol|tin|tong|bekas)";
const count = `(?:\\d+|${word}(?:[ -]+${word})*)`;
const containers = new RegExp(`\\b(${count})[ -]*(?:x\\s*)?${packs}\\b`, "giu");
const quantityForPrice = new RegExp(`\\b(${count})\\s+(?:for|untuk)\\s+(?=RM|\\d|${numeral}\\s+ringgit)|\\b(?:for|untuk)\\s+(${count})(?=\\s*[.!?]?$)`, "iu");
const forQuantity = new RegExp(`\\b(?:for|untuk|per)\\s+(${count})\\s*([a-z]+)\\b`, "iu");
const multiple = raw => {
  const n = amounts.get(raw.toLowerCase().replace(/[ -]+/g, " ")) ?? Number(raw);
  return !Number.isFinite(n) || n > 1;
};

export function hasBundlePrice(text) {
  if (/\b(?:bundle|combo|total|altogether|jumlah|keseluruhan|both|pair|dozen|bogo|kedua-dua|sepasang|sedozen)\b|\b(?:buy|beli)\b.{1,65}\b(?:get|dapat)\b|\b(?:get|dapat)\b.{1,40}\b(?:free|percuma|gratis)\b|(?:买|買).{0,8}(?:送|赠|贈)|免费|免費|一共|总共|總共|合计|合計|套装|套裝/i.test(text)) return true;
  for (const match of text.matchAll(containers)) if (multiple(match[1])) return true;
  const both = text.match(quantityForPrice);
  if (both && multiple(both[1] ?? both[2])) return true;
  // A quantity after "for" changes the selling basis. Weight and money have separate validators.
  const quantity = text.match(forQuantity);
  if (quantity && multiple(quantity[1]) && !/^(?:g|grams?|ringgit|sen|cents?)$/i.test(quantity[2])) return true;
  return /(?:[二两兩三四五六七八九十百]|[2-9]|\d{2,})\s*(?:[个個]\s*)?[盒箱袋罐瓶套包]/u.test(text);
}
