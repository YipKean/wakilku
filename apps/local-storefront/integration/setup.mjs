import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { createDecisionServer } from "../../../packages/ai-core/server/decision-http.mjs";
import { extractDraft } from "../../../primitives/link-import/dist/extract.js";

const { chromium, expect } = createRequire(new URL("../../../packages/ui/package.json", import.meta.url))("@playwright/test");
const databaseUrl = new URL(process.env.WAKILKU_SETUP_TEST_DATABASE_URL);
assert.equal(databaseUrl.hostname, "127.0.0.1");
const fixtureDatabase = databaseUrl.pathname.slice(1);
assert.ok(["wakilku_onboarding", "wakilku_onboarding_proof"].includes(fixtureDatabase), "Use an isolated first-release fixture");
const port = Number(process.env.WAKILKU_SETUP_TEST_PORT || 14320);
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535);
const origin = "http://127.0.0.1:" + port;
const app = fileURLToPath(new URL("../", import.meta.url));

// Limit the deterministic screen to the exact test fixture and this test process.
const fixtureUrl = "https://ah-bakes.example/";
const html = await readFile(new URL("../../../packages/business/fixtures/ah-bakes-v1.html", import.meta.url), "utf8");
const known = new Set();
await extractDraft(html, fixtureUrl, async text => { known.add(text); return "continue_untrusted"; });
let clearSample = false;
const token = randomBytes(32).toString("base64url");
const decision = createDecisionServer({
  tokens: { external: token },
  screen: async (source, text) => ({ route: clearSample && source === "external" && known.has(text) ? "continue_untrusted" : "hold" }),
});
decision.listen(0, "127.0.0.1");
await once(decision, "listening");
const service = spawn(process.execPath, ["server.mjs"], {
  cwd: app,
  env: { ...process.env, DATABASE_URL: databaseUrl.href,
    FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099", WAKILKU_OPERATOR_REHEARSAL: "yes",
    WAKILKU_STOREFRONT_ONBOARDING: "1", WAKILKU_ONBOARDING_PROOF: fixtureDatabase === "wakilku_onboarding_proof" ? "1" : "0", WAKILKU_STOREFRONT_PORT: String(port),
    WAKILKU_SELLER_API_PORT: "0", OPENAI_API_KEY: "", WAKILKU_PROVIDER_ENV: "/dev/null",
    WAKILKU_DECISION_PORT: String(decision.address().port), WAKILKU_DECISION_EXTERNAL_TOKEN: token,
  }, stdio: ["ignore", "pipe", "inherit"],
});
const stopped = once(service, "exit");
let browser;
try {
  const started = new Promise(resolve => service.stdout.once("data", resolve));
  await Promise.race([started, stopped.then(() => { throw Error("Storefront exited before it became ready"); }),
    delay(15000, null, { ref: false }).then(() => { throw Error("Storefront startup timed out"); })]);
  browser = await chromium.launch();
  const owner = await browser.newPage({ viewport: { width: 375, height: 825 }, reducedMotion: "reduce" });
  const buyer = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const errors = [];
  for (const page of [owner, buyer]) {
    await page.addInitScript(() => localStorage.setItem("wk-language", "en-MY"));
    page.on("pageerror", error => errors.push(error.message));
    // The operator path and curated snapshot must succeed with every outside host blocked.
    await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
  }
  await buyer.goto(origin + "/shops");
  await expect(buyer.getByText("No shops found.")).toBeVisible();
  await owner.goto(origin + "/owner/setup");
  const code = await readFile(app + ".local/" + fixtureDatabase + "-owner-code", "utf8");
  await expect(owner.getByLabel("Operator code")).toBeVisible();
  await owner.getByLabel("Operator code").fill(code.trim());
  await owner.getByRole("button", { name: "Open workspace" }).click();
  const enterSource = async () => {
    await owner.locator('input[name="shop-url"]').fill(fixtureUrl);
    await owner.getByRole("button", { name: "Read page" }).click();
  };
  await enterSource();
  await expect(owner.getByText(/Import held for screening/)).toBeVisible();
  await owner.getByRole("link", { name: "Edit draft manually" }).click();
  await owner.locator(".listing-summary").getByRole("button", { name: "Open current draft" }).click();
  await expect(owner.getByRole("button", { name: "Review publication" })).toHaveCount(0);
  await owner.getByRole("button", { name: "Review storefront" }).click();
  clearSample = true;
  await enterSource();
  const review = owner.getByRole("button", { name: "Review storefront" });
  await expect(review).toBeDisabled();
  await owner.getByRole("combobox", { name: "Availability" }).selectOption("made_to_order");
  await owner.getByRole("button", { name: "Save private draft" }).click();
  await expect(review).toBeEnabled();
  await owner.reload();
  await owner.getByRole("button", { name: "Review storefront" }).click();
  const confirm = owner.getByRole("button", { name: "Confirm and publish storefront" });
  await expect(confirm).toBeVisible();
  await buyer.reload();
  await expect(buyer.getByText("No shops found.")).toBeVisible();
  await confirm.click();
  await expect(confirm).toHaveCount(0);
  await buyer.reload();
  await buyer.getByRole("link", { name: /Ah Bakes/ }).click();
  await expect(buyer.getByRole("heading", { name: "Matcha Cookies" })).toBeVisible();
  assert.match(buyer.url(), /\/shops#shop=00000000-0000-4000-8000-000000000001$/);
  await buyer.goto(origin + "/shops#shop=00000000-0000-4000-8000-000000000101");
  await expect(buyer.getByText("No shops found.")).toBeVisible();
  await expect(buyer.getByRole("heading", { name: "Matcha Cookies" })).toHaveCount(0);
  assert.deepEqual(errors, []);
  console.log("Fixture-screen browser proof passed: held import, private resumption, availability, explicit first release and shop-scoped directory.");
} finally {
  if (browser) await browser.close();
  if (service.exitCode === null && service.signalCode === null) { service.kill("SIGTERM"); await stopped; }
  decision.closeAllConnections();
  await new Promise(resolve => decision.close(resolve));
}
