import { isDeepStrictEqual } from "node:util";
import { createConversation } from "./conversation.mjs";
import { createProvider } from "./openai.mjs";
import { sellerTurn } from "./turn.mjs";

// Fictional listings. Each variant starts with exactly the same two-item draft.
const variants = [
  ["ms", "Kopi jadi tiga puluh satu ringgit dua puluh sen", 3120],
  ["zh", "Kopi 改成二十三令吉", 2300],
  ["mixed", "Please tukar Kopi to twenty-five ringgit", 2500],
  ["en", "Kopi RM36 for three boxes", null],
];
const live = process.argv.includes("--live");
const proseOnly = process.argv.includes("--prose-only");
const maxRequests = proseOnly ? 2 : 8;
// Ordinary prose deliberately exercises the online extractor as well as the local routes.
const prose = ["ms", "Untuk Kopi, harga yang saya nak sekarang tiga puluh satu ringgit dua puluh sen.", 3120];
if (live) variants.push(prose);
const key = live && process.env.OPENAI_API_KEY?.trim();
if (live && !key) throw new Error("Set OPENAI_API_KEY for the optional live text check.");
let requests = 0, extractions = 0;
const provider = live && createProvider(key, async (url, init) => {
  if (requests >= maxRequests) throw new Error("Request limit reached.");
  requests++;
  if (new URL(url).pathname.endsWith("/responses")) extractions++;
  return fetch(url, init);
});

for (const [language, text, amount] of proseOnly ? [prose] : variants) {
  const chat = createConversation();
  const before = chat.turn("Add Pandan cake RM18 per box of 6, Kopi cake RM12 per box of 4");
  const expected = before.options.map((option, i) => i === 1 && amount !== null ? { ...option, priceSen: amount } : option);
  let result;
  try {
    const previousExtractions = extractions;
    const after = await sellerTurn(chat, provider, { text, online: live });
    const same = isDeepStrictEqual(after.options, before.options);
    if (after.reviewed || (!isDeepStrictEqual(after.options, expected) && !same)) result = "wrong edit";
    else if (amount !== null && same) result = "missed edit";
    else if (after.revision !== before.revision + Number(amount !== null)) result = "wrong revision";
    else if (amount === null && !/bundle|three|3|offer|boxes/i.test(after.reply)) result = "generic clarification";
    else result = "pass";
    const route = extractions > previousExtractions ? "extractor" : "local";
    console.log(JSON.stringify({ mode: live ? "live" : "offline", route, language, text, result, turns: 1, reply: after.reply }));
  } catch (error) {
    result = "request failed";
    console.error(JSON.stringify({ mode: live ? "live" : "offline", language, result, status: error.status ?? null }));
  }
  if (result !== "pass") process.exitCode = 1;
  if (result === "request failed" && live) break;
}
if (live) console.log(`Sent ${requests} of at most ${maxRequests} provider requests.`);
