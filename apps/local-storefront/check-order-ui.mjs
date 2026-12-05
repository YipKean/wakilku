import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

// The workspace UI package owns the Playwright install used for browser checks.
const { chromium } = createRequire(new URL("../../packages/ui/package.json", import.meta.url))("@playwright/test");
const url = new URL(process.env.WAKILKU_BROWSER_TEST_ORIGIN);
if (url.protocol !== "http:" || url.hostname !== "127.0.0.1" || !url.port)
  throw Error("Choose a dedicated 127.0.0.1 test storefront");
const code = await readFile(process.env.WAKILKU_TEST_OWNER_CODE_FILE, "utf8");
const origin = url.origin;
const browser = await chromium.launch();
try {
  const owner = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const buyer = await browser.newPage({
    viewport: { width: 375, height: 825 }, hasTouch: true, reducedMotion: "reduce",
  });
  const errors = [];
  for (const page of [owner, buyer]) {
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(() => localStorage.setItem("wk-language", "en-MY"));
  }
  await owner.goto(origin + "/owner");
  await owner.getByText("Local rehearsal code", { exact: true }).waitFor();
  if (!await owner.getByLabel("Operator code").isVisible())
    await owner.getByText("Local rehearsal code", { exact: true }).click();
  await owner.getByLabel("Operator code").fill(code.trim());
  await owner.getByRole("button", { name: "Open workspace" }).click();
  await owner.locator(".listing-summary").getByRole("button", { name: "Open current draft" }).click();

  await buyer.goto(origin);
  const catalogue = async () => (await (await buyer.request.get(origin + "/api/shop")).json()).data;
  const snapshot = await catalogue();
  assert.equal(snapshot.businesses[0]?.name, "Ah Bakes", "Use the fictional demo shop");
  if (!snapshot.products.length) {
    await buyer.getByText("No products are currently listed.").waitFor();
    await owner.getByRole("button", { name: "Review publication" }).click();
    await owner.getByRole("button", { name: "Confirm publication" }).waitFor();
    assert.equal((await catalogue()).products.length, 0);
    await owner.getByRole("button", { name: "Confirm publication" }).click();
    await owner.getByRole("button", { name: "Review withdrawal" }).waitFor();
    await buyer.reload();
  }
  const product = (await catalogue()).products.find(p => p.name === "Matcha Cookies");
  assert.equal(product?.price_minor, 2800);
  assert.equal(product.quantity_per_unit, 10);
  const card = buyer.locator("article").filter({ has: buyer.getByRole("heading", { name: product.name, exact: true }) });
  const orders = async () => (await (await owner.request.get(origin + "/api/orders")).json()).data.order_requests;
  const initialCount = (await orders()).length;
  await card.getByRole("button", { name: "Request an order" }).press("Enter");
  await card.getByRole("spinbutton").fill("2");
  await card.getByLabel("Your name").fill("Test Buyer");
  await card.getByLabel("Phone number or email").fill("buyer@example.test");
  await card.getByRole("button", { name: "Send order request" }).waitFor();
  assert.match(await card.locator("form").innerText(), /box of 10/);
  assert.match(await card.locator("form").innerText(), /RM\s?56\.00/);
  assert.match(await card.locator("form").innerText(), new RegExp("Listing revision " + product.revision));
  assert.equal((await orders()).length, initialCount);

  // Drop the first response after the server commits, then retry from a fresh page.
  let receiptId;
  const endpoint = "**/api/shops/" + product.business_id + "/orders";
  await buyer.route(endpoint, async route => {
    const response = await route.fetch();
    assert.equal(response.status(), 200);
    receiptId = (await response.json()).data.id;
    await route.abort();
  });
  await card.getByRole("button", { name: "Send order request" }).click();
  await card.getByRole("alert").filter({ hasText: "Receipt unavailable" }).waitFor();
  assert.equal((await orders()).length, initialCount + 1);
  await buyer.unroute(endpoint);
  await buyer.reload();
  await card.getByRole("button", { name: "Retry order request" }).click();
  await card.getByText(receiptId.slice(-8).toUpperCase(), { exact: false }).waitFor();
  assert.equal((await orders()).length, initialCount + 1);
  await buyer.reload();
  await card.getByText(receiptId.slice(-8).toUpperCase(), { exact: false }).waitFor();
  for (const locale of ["ms-MY", "zh-Hans-MY", "ta-MY", "en-MY"]) {
    await buyer.getByRole("combobox").selectOption(locale);
    assert.ok(await buyer.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await owner.goto(origin + "/owner/orders");
  const shortReference = receiptId.slice(-8).toUpperCase();
  await owner.getByRole("listitem").filter({ hasText: shortReference }).getByRole("button").click();
  await owner.getByText("buyer@example.test", { exact: true }).waitFor();
  assert.match(await owner.locator("dl").innerText(), /RM\s?56\.00/);
  const list = await orders();
  assert.ok(!Object.hasOwn(list.find(r => r.id === receiptId), "contact"));
  assert.deepEqual(errors, []);
  console.log("Seller confirmation, buyer review, retry after reload and matching seller receipt passed.");
} finally {
  await browser.close();
}
