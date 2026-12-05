import { mkdirSync, readFileSync, writeFileSync, linkSync, unlinkSync, mkdtempSync, rmdirSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readPublishedCatalogue } from "../../packages/buyer-agent/sqlite-catalogue.mjs";
import { search } from "../../packages/buyer-agent/catalogue.mjs";
import { createEnquiryReceiver } from "../../packages/seller-agent/enquiries.mjs";

const shop = "00000000-0000-4000-8000-000000000001";
const catalogue = fileURLToPath(new URL("../../assets/catalogue-library/wakilku.sqlite", import.meta.url));

export function localKey(dir) {
  const path = join(dir, "service.key");
  try { return readFileSync(path, "utf8"); } catch (error) { if (error.code !== "ENOENT") throw error; }
  // Publish a fully written key even if two roles start at once.
  const tmp = mkdtempSync(join(dir, ".key-"));
  const file = join(tmp, "key");
  try {
    writeFileSync(file, randomBytes(32).toString("hex"), { mode: 0o600 });
    try { linkSync(file, path); } catch (error) { if (error.code !== "EEXIST") throw error; }
  } finally { unlinkSync(file); rmdirSync(tmp); }
  return readFileSync(path, "utf8");
}

export function ahBakesConfig(dir, port = 8794) {
  const [item] = search(readPublishedCatalogue(catalogue, shop), { query: "matcha cookies" });
  if (item?.business_id !== shop || item.seller !== "Ah Bakes" || item.name !== "Matcha Cookies") {
    throw new Error("Ah Bakes’ published Matcha Cookies listing is unavailable.");
  }
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const secret = localKey(dir);
  if (!/^[a-f0-9]{64}$/.test(secret)) throw new Error("Invalid local pickup service key.");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid local pickup port.");
  const origin = "http://127.0.0.1:" + port;
  const inbox = join(dir, "ah-bakes-inbox.sqlite");
  return { shop, item, catalogue, secret, port, inbox, env: {
    WAKILKU_ENQUIRY_SHOP_ID: shop, WAKILKU_PICKUP_INBOX: inbox,
    WAKILKU_SELLER_BOT_BUSINESS_ID: shop, WAKILKU_SELLER_BOT_URL: origin + "/enquiries",
    WAKILKU_PICKUP_ROUTE_DB: join(dir, "buyer-routes.sqlite"), WAKILKU_PICKUP_URL: origin + "/telegram/pickup",
    WAKILKU_PICKUP_SECRET: secret,
  } };
}

export async function startLocalReceiver(config) {
  const receiver = createEnquiryReceiver({ shopId: config.shop, dbPath: config.inbox, cataloguePath: config.catalogue, pickupSecret: config.secret });
  await receiver.listen(config.port);
  return receiver;
}


async function verifyReceiver(config) {
  const response = await fetch(config.env.WAKILKU_PICKUP_URL + "/health", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(3000),
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + config.secret }, body: "{}",
  });
  if (!response.ok) throw new Error("The configured local Ah Bakes inbox did not authenticate.");
  const health = await response.json();
  if (health.status !== "ready" || health.business_id !== config.shop) throw new Error("Local inbox belongs to a different shop.");
}

if (import.meta.main) {
  process.umask(0o077);
  const state = process.env.WAKILKU_LOCAL_DIR || fileURLToPath(new URL("./.local/ah-bakes/", import.meta.url));
  const config = ahBakesConfig(resolve(state), Number(process.env.WAKILKU_LOCAL_PORT || 8794));
  Object.assign(process.env, config.env);
  const role = process.argv[2];
  if (role === "receiver") {
    const receiver = await startLocalReceiver(config);
    console.info("Ah Bakes · Matcha Cookies · local pickup inbox listening on 127.0.0.1:" + config.port);
    for (const signal of ["SIGINT","SIGTERM"]) process.once(signal, async () => { await receiver.close(); });
  } else if (role === "check") {
    await verifyReceiver(config);
    console.info("Verified Ah Bakes · Matcha Cookies · RM" + (config.item.price_minor / 100) + " per " + config.item.unit + " · authenticated local pickup inbox.");
  } else if (role === "buyer") {
    await verifyReceiver(config);
    // Always select this verified local catalogue for this launcher.
    delete process.env.WAKILKU_MCP_URL;
    const { runBuyer } = await import("../../packages/buyer-agent/telegram/bot.mjs");
    await runBuyer();
  } else if (role === "seller") {
    await verifyReceiver(config);
    const { runSeller } = await import("./seller-bot.mjs");
    await runSeller();
  } else throw new Error("Choose receiver, buyer or seller.");
}
