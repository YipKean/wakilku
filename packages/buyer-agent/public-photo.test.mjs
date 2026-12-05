import assert from "node:assert/strict";
import { mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import sharp from "sharp";
import { search, seedCatalogue } from "./catalogue.mjs";
import { pictureResult } from "./picture-card.mjs";

test("published media resolves to the same first-ranked photo in widget metadata and the JPEG", async t => {
  const directory = await mkdtemp(join(tmpdir(), "wakilku-photos-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const previous = process.env.WAKILKU_PUBLIC_ASSETS_DIR;
  process.env.WAKILKU_PUBLIC_ASSETS_DIR = directory;
  t.after(() => {
    if (previous === undefined) delete process.env.WAKILKU_PUBLIC_ASSETS_DIR;
    else process.env.WAKILKU_PUBLIC_ASSETS_DIR = previous;
  });
  const catalogue = await seedCatalogue();
  const matcha = catalogue.products[0];
  const brownie = catalogue.products.find(p => p.name.includes("Brownies"));
  catalogue.products = [matcha, brownie];
  const redAsset = matcha.media[0].asset_id;
  const blueAsset = "99999999-9999-4999-8999-999999999999";
  brownie.media = [{ type: "image", asset_id: blueAsset }];
  const encode = color => sharp({ create: { width: 32, height: 32, channels: 3, background: color } });
  const red = await encode("#ff0000").webp().toBuffer();
  await writeFile(join(directory, redAsset + ".webp"), red);
  await writeFile(join(directory, blueAsset + ".png"), await encode("#0000ff").png().toBuffer());
  const render = () => pictureResult({ products: search(catalogue, {}) }, {}, "", catalogue);
  const output = await render();
  const items = output._meta["wakilku/display"].items;
  assert.deepEqual(items.map(i => [i.product_id, i.artwork]), [[brownie.id, "photo"], [matcha.id, "photo"]]);
  assert.match(items[0].photo, /^data:image\/jpeg;base64,/);
  const widgetPhoto = Buffer.from(items[0].photo.split(",")[1], "base64");
  const pixel = async (input, left, top) => sharp(input).extract({ left, top, width: 1, height: 1 }).removeAlpha().raw().toBuffer();
  const widgetPixel = await pixel(widgetPhoto, 5, 5);
  const raster = Buffer.from(output.content.find(item => item.type === "image").data, "base64");
  const renderedPixel = await pixel(raster, 610, 145);
  for (const rgb of [widgetPixel, renderedPixel]) assert.ok(rgb[2] > 220 && rgb[0] < 30);

  await rm(join(directory, blueAsset + ".png"));
  await symlink(join(directory, redAsset + ".webp"), join(directory, blueAsset + ".jpg"));
  const missing = (await render())._meta["wakilku/display"].items[0];
  assert.equal(missing.artwork, "brand");
  assert.equal(missing.photo, undefined);
  brownie.media = [{ type: "image", asset_id: "../" + redAsset }];
  assert.equal((await render())._meta["wakilku/display"].items[0].artwork, "brand");

  matcha.status = "unpublished";
  const withdrawn = await render();
  assert.deepEqual(withdrawn._meta["wakilku/display"].items.map(i => i.product_id), [brownie.id]);
  assert.doesNotMatch(JSON.stringify(withdrawn.structuredContent), /Matcha Cookies/);
  catalogue.businesses[0].status = "unpublished";
  const hiddenShop = await render();
  assert.deepEqual(hiddenShop._meta["wakilku/display"].items, []);
  assert.ok(hiddenShop.content.every(block => block.type !== "image"));
});
