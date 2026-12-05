import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { Readable } from "node:stream";
import { fileURLToPath, pathToFileURL } from "node:url";
import { editableKeys } from "../../packages/business/dist/model.js";
import { localPool } from "../../packages/business/dist/database.js";
import { provisionSession, tokenHash } from "../../packages/business/local-session.mjs";
import { readPhoto } from "../../packages/business/product-photo.mjs";

const require = createRequire(new URL("../../packages/business/package.json", import.meta.url));
const sharp = require("sharp");
const fixture = JSON.parse(await readFile(new URL("../../agamennon-codex/contracts/fixtures/product.json", import.meta.url)));
const shop = "/v1/public/businesses/" + fixture.business_id;
const seller = "/v1/seller/products/" + fixture.id;
const product = "/v1/products/" + fixture.id;
const hash = bytes => createHash("sha256").update(bytes).digest("hex");

// The caption is part of the picture so it also survives a host displaying just a thumbnail.
async function illustration() {
  const source = await readFile(new URL("../../packages/buyer-agent/assets/matcha-illustration.jpg", import.meta.url));
  const caption = Buffer.from('<svg width="800" height="60"><rect width="800" height="60" fill="#153f39"/>' +
    '<text x="400" y="43" text-anchor="middle" fill="#fff" font-family="sans-serif" font-size="37">Demo illustration</text></svg>');
  return sharp(source).composite([{ input: caption, gravity: "south" }]).jpeg({ quality: 92 }).toBuffer();
}

export async function publishDemoIllustration(origin, token) {
  const address = new URL(origin);
  assert.equal(address.hostname, "127.0.0.1");
  assert.equal(address.protocol, "http:");
  assert.equal(address.origin, origin);
  const source = await illustration();
  const request = Object.assign(Readable.from([source]), { headers: { "content-type": "image/jpeg" } });
  const digest = hash((await readPhoto(request)).jpeg);
  async function get(path, { method = "GET", body, headers = {}, authenticated = true } = {}) {
    const res = await fetch(origin + path, { method, redirect: "error", signal: AbortSignal.timeout(8000),
      headers: { ...(authenticated && { authorization: "Bearer " + token }), ...headers }, body });
    if (!res.ok) {
      await res.body?.cancel();
      throw new Error(method + " " + path + " returned HTTP " + res.status);
    }
    return res;
  }
  async function json(path, method = "GET", value, headers) {
    const res = await get(path, { method, body: JSON.stringify(value), headers: {
      ...(value && { "content-type": "application/json" }), ...headers,
    } });
    const result = await res.json();
    assert.equal(result.success, true);
    return result.data;
  }
  const publicPhoto = asset => shop + "/products/" + fixture.id + "/photos/" + asset;
  async function verifyJpeg(path, authenticated) {
    const photo = await get(path, { authenticated });
    assert.equal(photo.headers.get("content-type"), "image/jpeg");
    const bytes = Buffer.from(await photo.arrayBuffer());
    assert.equal(hash(bytes), digest, "The existing photo differs from the shipped, labelled demo illustration");
  }

  function checkFixture(record) {
    const { media, revision, status, updated_at, ...fixed } = record;
    assert.deepEqual({ ...fixed, media: fixture.media, revision: fixture.revision,
      status: fixture.status, updated_at: fixture.updated_at }, fixture, "Seller-edited fixture. Stopping.");
    assert.ok(["pending_review", "published", "unpublished"].includes(status), "Unsupported fixture state");
    assert.ok(media.length === fixture.media.length || media.length === fixture.media.length + 1, "Seller media changed");
    assert.deepEqual(media.slice(-fixture.media.length), fixture.media, "Seller media changed");
    if (media.length > fixture.media.length) {
      assert.equal(media[0].type, "image");
      return media[0].asset_id;
    }
  }

  async function confirm(action, owner, expectedFields) {
    const binding = { expected_revision: owner.product.revision, draft_revision: owner.draft.revision };
    const review = await json(product + "/review", "POST", { action, ...binding });
    assert.deepEqual(review.fields, expectedFields, "Seller review changed before confirmation");
    assert.equal(review.product_id, fixture.id);
    assert.equal(review.action, action);
    assert.equal(review.expected_revision, binding.expected_revision);
    assert.equal(review.draft_revision, binding.draft_revision);
    return json(product + (action === "withdraw" ? "/unpublish" : "/publish"), "POST",
      { ...binding, approval_id: review.approval_id, confirmed: true }, { "idempotency-key": randomUUID() });
  }

  let owner = await json(seller);
  const existingCover = checkFixture(owner.product);
  let asset = checkFixture(owner.draft.data);
  if (asset) await verifyJpeg(seller + "/photos/" + asset, true);
  if (existingCover) {
    assert.equal(existingCover, asset, "The private draft has different media");
    if (owner.product.status === "published") {
      await verifyJpeg(publicPhoto(asset), false);
      return { status: "already_published", product_id: fixture.id, revision: owner.product.revision,
        asset_id: asset, public_jpeg: origin + publicPhoto(asset), sha256: digest };
    }
  }
  if (!asset) {
    // A repeated attempt can resume after staging, saving, withdrawing, or publishing.
    const staged = await get(seller + "/photos", { method: "POST", body: source, headers: {
      "content-type": "image/jpeg", "x-draft-revision": String(owner.draft.revision), "idempotency-key": randomUUID(),
    } });
    const { data } = await staged.json();
    assert.equal(data.draft_revision, owner.draft.revision);
    asset = data.asset_id;
    const fields = Object.fromEntries(editableKeys.map(key => [key, owner.draft.data[key]]));
    fields.media = [{ asset_id: asset, type: "image" }, ...fields.media];
    const saved = await json(seller + "/draft", "PUT", { draft_revision: owner.draft.revision, fields });
    owner = { product: owner.product, draft: saved };
    assert.equal(checkFixture(saved.data), asset);
    await verifyJpeg(seller + "/photos/" + asset, true);
  }
  if (owner.product.status === "published") {
    // Existing orders and receipts remain associated with the same product ID.
    owner.product = await confirm("withdraw", owner, owner.product);
    assert.equal(owner.product.status, "unpublished");
  }
  const published = await confirm("publish", owner, owner.draft.data);
  assert.equal(checkFixture(published), asset);
  await verifyJpeg(publicPhoto(asset), false);
  return { status: "published", product_id: fixture.id, revision: published.revision,
    asset_id: asset, public_jpeg: origin + publicPhoto(asset), sha256: digest };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert.deepEqual(process.argv.slice(2), ["--publish-demo-illustration"],
    "Use --publish-demo-illustration to approve the labelled fixture illustration on the local submission stack");
  // Bind this operator command to the submission's own service and database on this machine.
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const endpoint = execFileSync("docker", ["compose", "-p", "wakilku_submission_20261205", "-f",
    "apps/local-storefront/compose.yaml", "port", "storefront-db", "5432"], { cwd: root, encoding: "utf8" }).trim();
  assert.match(endpoint, /^127\.0\.0\.1:\d+$/);
  process.env.DATABASE_URL = "postgres://postgres@" + endpoint + "/wakilku_storefront";
  const pool = localPool();
  let token;
  try {
    token = await provisionSession(pool, "seller");
    console.log(JSON.stringify(await publishDemoIllustration("http://127.0.0.1:18881", token)));
  } finally {
    try {
      if (token) await pool.query("UPDATE local_demo_sessions SET revoked_at=clock_timestamp() WHERE token_hash=$1", [tokenHash(token)]);
    } finally { await pool.end(); }
  }
}
