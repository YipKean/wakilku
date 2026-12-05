import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { closeSync, openSync } from "node:fs";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { localKey } from "../../apps/telegram/ah-bakes-local.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const app = join(root, "apps/local-storefront");
const state = join(root, ".local/submission");
const business = "00000000-0000-4000-8000-000000000001";
const product = "00000000-0000-4000-8000-000000000002";
const origin = port => `http://127.0.0.1:${port}`;
const catalogue = origin(18881) + "/v1/public/businesses/" + business + "/catalogue";
const inbox = join(state, "enquiries.sqlite");
const decisionToken = randomBytes(32).toString("base64url");
const databaseUrl = process.env.DATABASE_URL;

// Give each service only its own configuration, including the shared public read address.
const baseEnv = { ...process.env, OPENAI_API_KEY: "", WAKILKU_PROVIDER_ENV: "/dev/null" };
for (const key of Object.keys(baseEnv)) {
  if ((key.startsWith("WAKILKU_") && key !== "WAKILKU_PROVIDER_ENV") ||
      /^(DATABASE_URL|PORT|HOST|MCP_ALLOWED_ORIGIN|TELEGRAM_.*)$/.test(key)) delete baseEnv[key];
}
const children = new Set();
const exits = [];
let stopping = false;
let ownsPidFile = false;
let notify;
const ended = new Promise(resolve => { notify = resolve; });

function run(name, command, args, env = {}, cwd = root) {
  const log = openSync(join(state, name + ".log"), "a", 0o600);
  let child;
  try {
    child = spawn(command, args, { cwd, env: { ...baseEnv, ...env }, stdio: ["ignore", log, log] });
  } finally {
    closeSync(log);
  }
  children.add(child);
  child.once("error", error => notify(new Error(`${name}: ${error.message}`)));
  exits.push(new Promise(resolve => child.once("close", (code, signal) => {
    children.delete(child);
    if (!stopping) notify(new Error(`${name} stopped (${signal || code}). See ${state}/${name}.log`));
    resolve();
  })));
}

async function waitFor(url, status = 200) {
  for (let attempt = 0; attempt < 160; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1000) });
      await response.body?.cancel();
      if (response.status === status) return;
    } catch { /* The process can be loading its database or fixtures. */ }
    const result = await Promise.race([ended, delay(250)]);
    if (result) throw result;
    if (stopping) throw new Error("Startup interrupted");
  }
  throw new Error(`Timed out waiting for ${url}. See logs in ${state}.`);
}

async function requireFree(port) {
  const socket = createServer();
  await new Promise((resolve, reject) => {
    socket.once("error", error => reject(new Error(`Cannot use 127.0.0.1:${port}: ${error.code}`)));
    socket.listen(port, "127.0.0.1", () => socket.close(resolve));
  });
}

process.umask(0o077);
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => {
  stopping = true;
  notify();
});
try {
  await mkdir(state, { recursive: true, mode: 0o700 });
  for (const port of [4317, 4409, 4509, 9099, 18877, 18878, 18879, 18880, 18881]) await requireFree(port);
  run("auth", join(app, "node_modules/.bin/firebase"), [
    "emulators:start", "--only", "auth", "--project", "demo-wakilku", "--import", "emulator",
  ], { CI: "1", FIREBASE_CLI_DISABLE_TELEMETRY: "1" }, app);
  await waitFor(origin(9099));
  run("decision", process.execPath, ["packages/ai-core/server/decision-http.mjs"], {
    PORT: "18880", WAKILKU_DECISION_EXTERNAL_TOKEN: decisionToken,
  });
  run("storefront", process.execPath, ["server.mjs"], {
    DATABASE_URL: databaseUrl, FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
    WAKILKU_STOREFRONT_PORT: "4317", WAKILKU_SELLER_API_PORT: "18881",
    WAKILKU_ENQUIRY_DB: inbox, WAKILKU_OPERATOR_REHEARSAL: "yes",
    WAKILKU_DECISION_PORT: "18880", WAKILKU_DECISION_EXTERNAL_TOKEN: decisionToken,
  }, app);
  await waitFor(catalogue);
  await waitFor(origin(4317) + "/api/shop");
  run("receiver", process.execPath, ["packages/seller-agent/enquiries.mjs"], {
    WAKILKU_ENQUIRY_PORT: "18878", WAKILKU_ENQUIRY_SHOP_ID: business,
    WAKILKU_ENQUIRY_DB: inbox, WAKILKU_CATALOGUE_URL: catalogue, WAKILKU_PICKUP_SECRET: localKey(state),
  });
  run("buyer", process.execPath, ["packages/buyer-agent/server.mjs"], {
    HOST: "127.0.0.1", PORT: "18877", WAKILKU_PUBLIC_ORIGIN: origin(18877),
    WAKILKU_CATALOGUE_MODE: "http", WAKILKU_BUSINESS_ID: business, WAKILKU_CATALOGUE_URL: catalogue,
    WAKILKU_SELLER_BOT_URL: origin(18878) + "/enquiries", WAKILKU_SELLER_BOT_BUSINESS_ID: business,
  });
  run("seller", process.execPath, ["packages/seller-agent/server.mjs"], {
    PORT: "18879", WAKILKU_SELLER_ORIGIN: origin(18881), WAKILKU_SELLER_SHOP_ID: business,
    WAKILKU_SELLER_PRODUCT_ID: product, WAKILKU_CAMPAIGN_DB: join(state, "campaigns.sqlite"),
  });
  await Promise.all([
    waitFor(origin(18877) + "/mcp", 405), waitFor(origin(18878) + "/missing", 404),
    waitFor(origin(18879)), waitFor(origin(18880) + "/v1/decisions", 405),
  ]);
  await writeFile(join(state, "supervisor.pid"), String(process.pid), { mode: 0o600 });
  ownsPidFile = true;
  console.log("WakilKu is ready. Public shop " + origin(4317) + "/ · Seller " + origin(4317) + "/owner");
  console.log("Buyer MCP " + origin(18877) + "/mcp · Seller chat " + origin(18879) + "/");
  console.log("Local records and logs: " + state + "\nCtrl-C stops the services. PostgreSQL retains its data.");
  const failure = await ended;
  if (failure) throw failure;
} catch (error) {
  if (!stopping) { console.error(error.message); process.exitCode = 1; }
} finally {
  stopping = true;
  for (const child of children) child.kill("SIGTERM");
  const timeout = setTimeout(() => { for (const child of children) child.kill("SIGKILL"); }, 5000);
  await Promise.all(exits);
  clearTimeout(timeout);
  if (ownsPidFile) await unlink(join(state, "supervisor.pid"));
}
