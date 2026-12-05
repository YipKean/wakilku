import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { illustrationsFor, privateArtwork } from "./preview-art.mjs";

test("private illustrations follow the selected shop, product and current source and survive reload", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "wakilku-art-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const source = {
    kind: "public_url",
    url: "https://store.example/products",
    sha256: "a".repeat(64),
    product_title: "Teapot",
  };
  const product = { product_id: "first", import: { source } };
  const claim = { business_id: "shop", claimed: true, products: [product] };
  const bytes = Buffer.from("illustration from test provider");
  let calls = 0;
  const generate = async ({ title }) => {
    calls++;
    assert.equal(title, "Teapot");
    return bytes;
  };
  const cache = privateArtwork(directory, generate);
  const [first, duplicate] = await Promise.all([
    cache.ensure(claim, source.url),
    cache.ensure(claim, source.url),
  ]);
  assert.deepEqual(first, duplicate);
  const [subject] = illustrationsFor(claim);
  assert.equal(first.image_url, "/api/setup/art/" + subject.id + ".png");
  const restarted = privateArtwork(directory, generate);
  assert.deepEqual(await restarted.ensure(claim, source.url), first);
  assert.equal(calls, 1);
  assert.deepEqual(await restarted.read(claim, subject.id), bytes);
  const other = { ...claim, business_id: "another-shop" };
  await assert.rejects(restarted.read(other, subject.id), { status: 404 });
  const ambiguous = {
    ...claim,
    products: [product, { ...product, product_id: "second" }],
  };
  await assert.rejects(cache.ensure(ambiguous, source.url), { status: 409 });
  assert.deepEqual(await cache.ensure(ambiguous, source.url, "first"), first);
  await assert.rejects(cache.ensure(claim, "https://other.example"), {
    status: 409,
  });
  await assert.rejects(cache.ensure({ ...claim, claimed: false }, source.url), {
    status: 409,
  });
  source.sha256 = "b".repeat(64);
  await assert.rejects(cache.read(claim, subject.id), { status: 404 });
  source.kind = "curated_snapshot";
  await assert.rejects(cache.ensure(claim, source.url), { status: 409 });
});

test("a failed image request can be retried", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "wakilku-art-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const url = "https://store.example/product";
  const source = {
    kind: "public_url",
    sha256: "a".repeat(64),
    product_title: "Shirt",
    url,
  };
  const claim = {
    claimed: true,
    business_id: "shop",
    products: [{ product_id: "shirt", import: { source } }],
  };
  let attempts = 0;
  const cache = privateArtwork(directory, async () => {
    if (++attempts === 1) throw Error("temporary provider failure");
    return Buffer.from("test image");
  });
  await assert.rejects(cache.ensure(claim, url));
  const { image_url } = await cache.ensure(claim, url);
  assert.ok(image_url.endsWith(".png"));
  assert.equal(attempts, 2);
});
