import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("review, dismiss, confirm, translate and reset using the keyboard", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Sahkan dan terbitkan" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Biskut matcha" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Batal" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(page.getByRole("status")).toHaveText("Draf");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(
    dialog.getByRole("button", { name: "Sahkan dan terbitkan" }),
  ).toBeFocused();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Diterbitkan");
  await page.getByRole("radio", { name: "English" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en-MY");
  await expect(page.getByRole("status")).toHaveText("Published");
  await page.getByRole("button", { name: "View draft again" }).click();
  await expect(page.getByRole("status")).toHaveText("Draft");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("article").first()).toContainText(
    "per box of 10",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(errors).toEqual([]);
});

test("built catalogue and credited photographs match the available assets", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const root = "/assets/catalogue-library/";
  const response = await request.get(root + "catalogue.json");
  if (response.headers()["content-type"]?.includes("json")) {
    const data = await response.json();
    const shops = new Set(
      data.businesses.filter((b) => b.status === "published").map((b) => b.id),
    );
    await expect(page.getByRole("article")).toHaveCount(
      data.products.filter(
        (p) => p.status === "published" && shops.has(p.business_id),
      ).length,
    );
  } else {
    await expect(page.getByRole("article")).toHaveCount(3);
  }
  const manifest = await request.get(root + "photos/credits.json");
  if (manifest.headers()["content-type"]?.includes("json")) {
    for (const photo of await manifest.json()) {
      const image = page.getByRole("img", { name: photo.alt });
      await image.scrollIntoViewIfNeeded();
      await expect
        .poll(() => image.evaluate((el) => el.naturalWidth))
        .toBeGreaterThan(0);
      const figure = page.locator("figure").filter({ has: image });
      await expect(
        figure.getByRole("link", { name: photo.author }),
      ).toHaveAttribute("href", photo.sourceUrl);
      await expect(
        figure.getByRole("link", { name: photo.license }),
      ).toHaveAttribute("href", photo.licenseUrl);
      await expect(figure).toContainText(photo.changes);
    }
  }
});

test("failed catalogue read can be retried and private listings stay hidden", async ({
  page,
}) => {
  let failed = false;
  await page.route("**/catalogue.json", (route) => {
    if (!failed) {
      failed = true;
      return route.fulfill({ status: 503 });
    }
    return route.fulfill({
      json: {
        businesses: [
          { id: "shop", status: "draft" },
          { id: "other", status: "published" },
        ],
        products: [
          { business_id: "shop", status: "published" },
          { business_id: "other", status: "draft" },
        ],
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Cuba lagi" }).click();
  await expect(page.getByText("Tiada produk diterbitkan.")).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
});
