import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { campaignEventHandler } from "./catalogue-events.mjs";
import business from "../../proposal/contracts/catalogue-v1/business.json" with { type: "json" };
import product from "../../proposal/contracts/catalogue-v1/product.json" with { type: "json" };

const shop = "00000000-0000-4000-8000-000000000001";
const a = "00000000-0000-4000-8000-000000000002";
const b = "00000000-0000-4000-8000-000000000003";
const row = (id, revision = 1, extra = {}) => ({ ...product, id, business_id: shop, status: "published", revision,
  name: id === a ? "Matcha Cookies" : "Pandan Cake", price_minor: 2800, unit: "box", quantity_per_unit: 10,
  availability: "made_to_order", ...extra });
const event = (product_id, revision = 1, event_type = "product.published.v1") => ({ event_id: "00000000-0000-4000-8000-000000000004",
  source: "business-service", schema_version: 1, event_type, business_id: shop, data: { product_id, revision } });

test("T1 v1 events reread one authorized shop; campaigns stay per product and edits survive duplicates", async () => {
  const current = { businesses: [business], products: [row(a), row(b, 1, { unit: "cake", quantity_per_unit: 1, availability: "out_of_stock" })] };
  let scope;
  const receive = campaignEventHandler(shop, { async readPublished(id) { scope = id; return structuredClone(current); } });
  const first = await receive(event(a));
  const edited = receive.getCampaign(a).edit(first.draft.revision, { caption: "A revised caption" });
  const approved = receive.getCampaign(a).approve(edited.revision);
  const [cake, duplicate] = await Promise.all([receive(event(b)), receive(event(b))]);
  assert.deepEqual(cake, duplicate);
  assert.equal(cake.draft.caption, "Pandan Cake (out of stock). RM28.00 per cake.");
  assert.doesNotMatch(cake.draft.script, /cookie/i);
  assert.deepEqual((await receive(event(a))).draft, approved);
  assert.equal(scope, shop);
  assert.equal(first.availability, "made_to_order");
});

test("withdrawal invalidates prior draft; retries reread and failures remain retryable", async () => {
  const current = { businesses: [business], products: [row(a)] };
  const receive = campaignEventHandler(shop, { async readPublished(id) { assert.equal(id, shop); return structuredClone(current); } });
  const draft = (await receive(event(a))).draft;
  const approved = receive.getCampaign(a).approve(draft.revision);
  current.products = [];
  assert.equal((await receive(event(a))).action, "remove");
  assert.throws(() => receive.getCampaign(a).export(approved.revision), /Stale/);
  assert.equal((await receive(event(a, 2, "product.unpublished.v1"))).action, "remove");
  assert.throws(() => receive.getCampaign(a).export(approved.revision), /Stale/);
  current.products = [row(a, 3)];
  assert.equal((await receive(event(a, 1))).draft.caption.includes("RM28.00"), true);
  const failing = campaignEventHandler(shop, { async readPublished() { throw Error("temporary"); } });
  await assert.rejects(failing(event(a)), /temporary/);
});

test("malformed and cross-shop snapshots fail closed; unrelated events are ignored", async () => {
  const receive = campaignEventHandler(shop, { async readPublished() { return { businesses: [business], products: [row(a, 1, { business_id: b })] }; } });
  assert.deepEqual(await receive({ ...event(a), event_type: "business.updated.v1" }), { action: "ignore" });
  await assert.rejects(receive(event(a)), /invalid_public_catalogue/);
  await assert.rejects(receive(event("bad")), /Invalid/);
});

test("a failed read blocks export until recovery, and a newer price requires new approval", async () => {
  let current = row(a);
  const receive = campaignEventHandler(shop, { readPublished() {
    if (!current) throw Error("offline");
    return { businesses: [business], products: [current] };
  } });
  const { draft } = await receive(event(a));
  const manager = receive.getCampaign(a);
  const edited = manager.edit(draft.revision, { caption: "Seller's caption" });
  const approved = manager.approve(edited.revision);
  current = null;
  const retry = receive(event(a));
  assert.throws(() => manager.export(approved.revision), /Stale/);
  await assert.rejects(retry, /offline/);
  assert.throws(() => manager.export(approved.revision), /Stale/);
  current = row(a);
  assert.deepEqual((await receive(event(a))).draft, approved);
  assert.match(manager.export(approved.revision), /Seller's caption/);
  current = row(a, 2, { price_minor: 3100 });
  const updated = (await receive(event(a))).draft;
  assert.equal(updated.approved, false);
  assert.match(updated.caption, /RM31.00/);
  assert.throws(() => manager.export(approved.revision), /Stale/);
});

test("optional SQLite drafts survive restart, require renewed approval, and reject stale writers", async t => {
  const directory = mkdtempSync(join(tmpdir(), "wakilku-campaign-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const storagePath = join(directory, "campaigns.sqlite");
  const catalogue = { async readPublished() { return { businesses: [business], products: [row(a)] }; } };
  const first = campaignEventHandler(shop, catalogue, { storagePath });
  const initial = (await first(event(a))).draft;
  const edited = first.getCampaign(a).edit(initial.revision, { caption: "Saved seller edit" });
  first.close();

  const restarted = campaignEventHandler(shop, catalogue, { storagePath });
  const restored = (await restarted(event(a))).draft;
  assert.equal(restored.caption, "Saved seller edit");
  assert.equal(restored.approved, false);
  const staleInstance = campaignEventHandler(shop, catalogue, { storagePath });
  const staleDraft = (await staleInstance(event(a))).draft;
  const winner = restarted.getCampaign(a).edit(restored.revision, { script: "Updated script" });
  assert.throws(() => staleInstance.getCampaign(a).edit(staleDraft.revision, { caption: "Lost update" }), /Stale/);
  assert.equal(winner.approved, false);
  restarted.close();
  staleInstance.close();
});

test("SQLite withdrawal keeps revisions monotonic across restart and blocks stale republication", async t => {
  const directory = mkdtempSync(join(tmpdir(), "wakilku-campaign-withdraw-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const storagePath = join(directory, "campaigns.sqlite");
  let current = [row(a, 1)];
  const catalogue = { async readPublished() { return { businesses: [business], products: structuredClone(current) }; } };
  const first = campaignEventHandler(shop, catalogue, { storagePath });
  const original = (await first(event(a, 1))).draft;
  const approved = first.getCampaign(a).approve(original.revision);
  first.close();

  current = [];
  const withdrawal = campaignEventHandler(shop, catalogue, { storagePath });
  await withdrawal(event(a, 2, "product.unpublished.v1"));
  withdrawal.close();

  current = [row(a, 1)];
  const staleRestart = campaignEventHandler(shop, catalogue, { storagePath });
  await assert.rejects(staleRestart(event(a, 1)), /Stale public catalogue revision/);
  staleRestart.close();

  current = [row(a, 3)];
  const republished = campaignEventHandler(shop, catalogue, { storagePath });
  const fresh = (await republished(event(a, 3))).draft;
  assert.ok(fresh.revision > approved.revision);
  assert.throws(() => republished.getCampaign(a).export(approved.revision), /Stale/);
  republished.close();
});

test("an older catalogue snapshot cannot erase a newer saved campaign", async t => {
  const directory = mkdtempSync(join(tmpdir(), "wakilku-campaign-source-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const storagePath = join(directory, "campaigns.sqlite");
  const newerCatalogue = { async readPublished() { return { businesses: [business], products: [row(a, 3)] }; } };
  const newer = campaignEventHandler(shop, newerCatalogue, { storagePath });
  const latest = (await newer(event(a, 3))).draft;
  const saved = newer.getCampaign(a).edit(latest.revision, { caption: "Newest edit" });
  newer.close();

  const olderCatalogue = { async readPublished() { return { businesses: [business], products: [row(a, 2)] }; } };
  const stale = campaignEventHandler(shop, olderCatalogue, { storagePath });
  await assert.rejects(stale(event(a, 2)), /Stale public catalogue revision/);
  stale.close();

  const recovered = campaignEventHandler(shop, newerCatalogue, { storagePath });
  assert.deepEqual((await recovered(event(a, 3))).draft, saved);
  recovered.close();
});

test("a delayed publication sees withdrawal and revokes exports in another session", async t => {
  const directory = mkdtempSync(join(tmpdir(), "wakilku-campaign-shared-"));
  const storagePath = join(directory, "campaigns.sqlite");
  let products = [row(a, 3)];
  const catalogue = { readPublished: () => ({ businesses: [business], products }) };
  const first = campaignEventHandler(shop, catalogue, { storagePath });
  const second = campaignEventHandler(shop, catalogue, { storagePath });
  t.after(() => { first.close(); second.close(); rmSync(directory, { recursive: true }); });
  const { draft } = await first(event(a, 3));
  const manager = first.getCampaign(a);
  const approved = manager.approve(draft.revision);
  products = [];
  assert.equal((await second(event(a, 1))).action, "remove");
  assert.throws(() => manager.export(approved.revision), /Stale/);
  products = [row(a, 5)];
  assert.equal((await first(event(a, 5))).draft.approved, false);
});
