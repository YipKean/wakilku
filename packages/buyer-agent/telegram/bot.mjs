import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { pickupRoute } from "./pickup-route.mjs";
import { createBuyer } from "./buyer.mjs";

const username = "Wakilku_Buyer_Bot";
const commands = [
  { command: "browse", description: "Browse current products" },
  { command: "find", description: "Find a product by name" },
  { command: "budget", description: "Check a quantity against your budget" },
  { command: "help", description: "Show examples" },
];

export function telegramApi(token, signal, fetchImpl = fetch) {
  if (!/^\d+:[a-zA-Z0-9_-]{30,}$/.test(token ?? "")) throw new Error("Set TELEGRAM_BUYER_BOT_TOKEN.");
  return async (method, payload = {}) => {
    let body, headers;
    if (method === "sendPhoto") {
      body = new FormData();
      for (const [key, value] of Object.entries(payload)) {
        if (value === undefined) continue;
        if (key === "photo") {
          const bytes = Buffer.from(value, "base64");
          const isPng = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
          body.set(key, new Blob([bytes], { type: isPng ? "image/png" : "image/jpeg" }), isPng ? "product-list.png" : "product-card.jpg");
        } else {
          body.set(key, typeof value === "object" ? JSON.stringify(value) : String(value));
        }
      }
    } else {
      body = JSON.stringify(payload);
      headers = { "Content-Type": "application/json" };
    }
    let response, data;
    try {
      response = await fetchImpl("https://api.telegram.org/bot" + token + "/" + method, {
        method: "POST", body, headers, redirect: "error", signal: AbortSignal.any([signal, AbortSignal.timeout(45_000)]),
      });
      data = await response.json();
    } catch { throw new Error("Telegram connection failed."); }
    if (!response.ok || data?.ok !== true) {
      // API URLs contain the bot token. Never log request URLs or transport exceptions.
      const error = new Error("Telegram " + method + " failed (HTTP " + response.status + ").");
      error.code = data?.error_code ?? response.status;
      error.retryAfter = Number(data?.parameters?.retry_after) || 0;
      throw error;
    }
    return data.result;
  };
}

export async function connectCatalogue(endpoint) {
  const url = new URL(endpoint);
  if (url.username || url.password || url.search || url.hash ||
    (url.protocol !== "https:" && !(url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)))) {
    throw new Error("Use HTTPS or a loopback HTTP address for the buyer MCP endpoint.");
  }
  const client = new Client({ name: "wakilku-telegram-buyer", version: "1.0.0" });
  try {
    await client.connect(new StreamableHTTPClientTransport(url));
    const { tools } = await client.listTools();
    for (const name of ["search_products", "select_product", "check_product_budget", "get_seller_profile", "contact_seller_bot"]) {
      if (!tools.some(t => t.name === name)) throw new Error("Missing buyer tool");
    }
    return client;
  } catch {
    await client.close();
    throw new Error("Could not connect to the WakilKu buyer MCP tools.");
  }
}

// The local demo starts Kean’s unmodified MCP server on a free loopback port.
// The Telegram handler only uses the MCP client, including in this mode.
export async function localCatalogue(env = process.env) {
  const { createBuyerServer } = await import("../server.mjs");
  const { createSellerBot } = await import("../seller-bot.mjs");
  const { readPublishedCatalogue } = await import("../sqlite-catalogue.mjs");
  const database = fileURLToPath(new URL("../../../assets/catalogue-library/wakilku.sqlite", import.meta.url));
  const load = () => readPublishedCatalogue(database, "00000000-0000-4000-8000-000000000001");
  load();
  const server = createBuyerServer({ load, log: () => {}, bot: createSellerBot(env) ?? null });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return { server, url: "http://127.0.0.1:" + server.address().port + "/mcp" };
}

export async function poll({ api, handle, pickups, signal, ready = () => {} }) {
  let offset, lastBatch = 0, delay = 1000;
  while (!signal.aborted) {
    // Telegram can choose a fresh random update ID after a week of inactivity.
    if (Date.now() - lastBatch > 6 * 86400_000) offset = undefined;
    try {
      if (pickups) await pickups.drain();
      const updates = await api("getUpdates", { offset, timeout: lastBatch === 0 ? 0 : (pickups ? 5 : 25),
        allowed_updates: ["message", "callback_query"], limit: 50 });
      if (lastBatch === 0) { lastBatch = Date.now(); ready(); }
      for (const update of updates) {
        if (!Number.isSafeInteger(update.update_id)) continue;
        try {
          await handle(update);
        } catch {
          // Preserve the current card for a manual retry, including its seller enquiry key.
          const chat = update.callback_query?.message?.chat ?? update.message?.chat;
          if (chat?.type === "private") {
            await api("sendMessage", { chat_id: chat.id, text: "I couldn’t complete that step. Please try again." }).catch(() => {});
          }
        }
        offset = update.update_id + 1;
        lastBatch = Date.now();
      }
      delay = 1000;
    } catch (error) {
      if (signal.aborted) break;
      if ([401, 404, 409].includes(error.code)) throw error;
      console.warn("Telegram polling interrupted. Retrying.");
      await sleep(Math.max(delay, (error.retryAfter || 0) * 1000), undefined, { signal }).catch(() => {});
      delay = Math.min(delay * 2, 30000);
    }
  }
}

export async function runBuyer() {
  const controller = new AbortController();
  for (const sig of ["SIGTERM", "SIGINT"]) process.once(sig, () => controller.abort());
  const api = telegramApi(process.env.TELEGRAM_BUYER_BOT_TOKEN, controller.signal);
  const bot = await api("getMe");
  if (bot?.is_bot !== true || !Number.isSafeInteger(bot.id) || bot.username?.toLowerCase() !== username.toLowerCase()) {
    throw new Error("The token belongs to a different Telegram bot.");
  }
  const webhook = await api("getWebhookInfo");
  if (webhook.url) throw new Error("This bot has an active webhook. Check its existing deployment before using polling.");
  let demo, client, pickups;
  try {
    if (!process.env.WAKILKU_MCP_URL) demo = await localCatalogue();
    client = await connectCatalogue(process.env.WAKILKU_MCP_URL ?? demo.url);
    // Exercise a real catalogue read before reporting readiness.
    const probe = await client.callTool({ name: "search_products", arguments: { limit: 1 } });
    if (probe.isError || !Array.isArray(probe.structuredContent?.products)) throw new Error("The published catalogue is unavailable.");
    if (process.env.WAKILKU_PICKUP_ROUTE_DB) {
      pickups = pickupRoute({ path: process.env.WAKILKU_PICKUP_ROUTE_DB, endpoint: process.env.WAKILKU_PICKUP_URL,
        secret: process.env.WAKILKU_PICKUP_SECRET, shopId: process.env.WAKILKU_SELLER_BOT_BUSINESS_ID, botId: bot.id, api });
    }
    const handle = createBuyer({ botId: bot.id, api, pickups, demo: Boolean(demo),
      callTool: (name, args, meta) => client.callTool({ name, arguments: args, _meta: meta }) });
    await api("setMyCommands", { commands: pickups ? [...commands, { command: "pickup", description: "Ask the selected shop a pickup question" }, { command: "pickups", description: "Read your recent pickup answers" }] : commands, scope: { type: "all_private_chats" } });
    await poll({ api, handle, pickups, signal: controller.signal,
      ready: () => console.info("Polling @" + bot.username + " with " + (demo ? "the Ah Bakes demo catalogue." : "the configured buyer catalogue.")) });
  } finally {
    pickups?.close();
    await client?.close();
    demo?.server.close();
  }
}

if (import.meta.main) {
  runBuyer().catch(error => {
    // Only messages constructed here may reach the terminal, never raw provider errors.
    const safe = /^(Set TELEGRAM_BUYER_BOT_TOKEN\.|Telegram (?:connection failed\.|\w+ failed \(HTTP \d+\)\.)|The token belongs to a different Telegram bot\.|This bot has an active webhook\.|Could not connect to the WakilKu buyer MCP tools\.|The published catalogue is unavailable\.)/;
    console.error(safe.test(error.message) ? error.message : "Buyer bot stopped. Check the catalogue setup and network connection.");
    process.exitCode = 1;
  });
}
