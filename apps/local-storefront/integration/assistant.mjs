import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

// Run against a disposable storefront with a published Matcha Cookies fixture and operator login enabled.
// The test withdraws the listing and republishes the same terms through two explicit browser confirmations.
// Set WAKILKU_ASSISTANT_TEST_ORIGIN and WAKILKU_ASSISTANT_TEST_CODE_FILE before running this file.
const ui = createRequire(new URL("../../../packages/ui/package.json", import.meta.url));
const { chromium, expect } = ui("@playwright/test");
const origin = process.env.WAKILKU_ASSISTANT_TEST_ORIGIN;
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/, "Use an isolated loopback storefront");
const code = (await readFile(process.env.WAKILKU_ASSISTANT_TEST_CODE_FILE, "utf8")).trim();
const id = "00000000-0000-4000-8000-000000000002";
const readProduct = async () => {
  const response = await fetch(origin + "/api/shop");
  assert.equal(response.status, 200);
  return (await response.json()).data.products.find(p => p.id === id);
};
const initial = await readProduct();
assert.ok(initial, "Start with the published fictional Matcha Cookies fixture");
assert.equal(initial.name, "Matcha Cookies");
const browser = await chromium.launch();
try {
  for (const width of [360, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 820 }, reducedMotion: "reduce", hasTouch: width === 360 });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(() => localStorage.setItem("wk-language", "en-MY"));
    await page.goto(origin + "/owner/assistant");
    await expect(page.getByRole("heading", { name: "Seller assistant", exact: true })).toHaveCount(0);
    const codeField = page.getByLabel("Operator code");
    await codeField.waitFor({ state: "attached" });
    if (!await codeField.isVisible()) await page.getByText("Local rehearsal code", { exact: true }).click();
    await codeField.fill(code);
    await page.getByRole("button", { name: "Open workspace", exact: true }).click();
    const section = page.getByRole("region", { name: "Seller assistant", exact: true });
    await expect(section).toContainText(initial.name);
    await expect(section.getByLabel("What would you like to change?")).toBeEditable();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (width === 360) {
      await section.getByLabel("What would you like to change?").fill("summary");
      await section.getByRole("button", { name: "Send", exact: true }).click();
      await expect(section.getByRole("listitem").filter({ hasText: "summary" })).toHaveCount(1);
      await section.getByRole("button", { name: "Confirm draft details", exact: true }).click();
      await expect(section.getByRole("status")).toHaveText("Draft details confirmed.");
      await section.getByRole("button", { name: "Save private draft", exact: true }).click();
      await expect(section.getByRole("status")).toHaveText("Private draft saved.");
      await section.getByRole("button", { name: "Review withdrawal", exact: true }).click();
      await expect(section.getByRole("heading", { name: "Review listing" })).toBeFocused();
      await expect(section.locator("pre")).toContainText(initial.name);
      assert.equal((await readProduct()).revision, initial.revision);
      await section.getByRole("button", { name: "Confirm withdrawal", exact: true }).click();
      await expect(section.getByRole("status")).toContainText("unpublished");
      assert.equal(await readProduct(), undefined);
      await section.getByRole("button", { name: "Review publication", exact: true }).click();
      await expect(section.getByRole("heading", { name: "Review listing" })).toBeFocused();
      await expect(section.locator("pre")).toContainText("RM" + (initial.price_minor / 100).toFixed(2));
      assert.equal(await readProduct(), undefined);
      await section.getByRole("button", { name: "Confirm publication", exact: true }).click();
      await expect(section.getByRole("status")).toContainText("recorded published");
      const restored = await readProduct();
      assert.equal(restored.price_minor, initial.price_minor);
      assert.equal(restored.quantity_per_unit, initial.quantity_per_unit);
      assert.equal(restored.name, initial.name);
    }
    assert.deepEqual(errors, []);
    if (width === 1280) {
      const nav = await page.locator(".workspace-tabs").boundingBox();
      const panel = await section.boundingBox();
      assert.ok(panel.x >= nav.x + nav.width && panel.y < nav.y + 32);
    }
    await context.close();
    console.log(`PASS ${width}px authenticated seller assistant`);
  }
} finally {
  await browser.close();
}
