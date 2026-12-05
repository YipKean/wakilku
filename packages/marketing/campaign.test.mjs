import test from "node:test";
import assert from "node:assert/strict";
import { createCampaign } from "./campaign.mjs";

const listing = (overrides = {}) => ({
  published: true,
  productId: "matcha-cookie-1",
  productRevision: 1,
  priceSen: 2800,
  unit: "box",
  quantity: 10,
  ...overrides,
});

test("sync is idempotent for the current published revision and snapshots are copied", () => {
  const manager = createCampaign();
  const first = manager.sync(listing());
  const duplicate = manager.sync(listing());
  assert.deepEqual(duplicate, first);
  first.imageIds.push("pack");
  assert.deepEqual(manager.sync(listing()).imageIds, []);
});

test("stale source events stay rejected after withdrawal; reset clears source history", () => {
  const manager = createCampaign();
  manager.sync(listing({ productRevision: 2 }));
  assert.equal(manager.sync({ published: false, productId: "matcha-cookie-1", productRevision: 3 }), null);
  assert.equal(manager.sync(listing({ productRevision: 2 })), null);
  assert.equal(manager.sync({ published: false }), null);
  const restarted = manager.sync(listing({ productRevision: 1 }));
  assert.equal(restarted.revision, 4);
});

test("draft and invalid listings cannot create a campaign", () => {
  const manager = createCampaign();
  assert.equal(manager.sync({ ...listing(), published: false }), null);
  assert.throws(() => manager.sync(listing({ priceSen: 0 })), /Invalid/);
  assert.throws(() => manager.sync({ ...listing(), challenge: "private" }), /Invalid/);
  assert.equal(manager.sync({ published: false }), null);
});

test("source changes reset edits and approval, and export carries current source price and mock references", () => {
  const manager = createCampaign();
  const first = manager.sync(listing());
  assert.match(first.caption, /made to order.*RM28\.00 per box of 10/);
  assert.match(first.script, /RM28\.00 per box of 10/);
  const edited = manager.edit(first.revision, { caption: "Fresh cookies", imageIds: ["pack", "cookies"] });
  const approved = manager.approve(edited.revision);
  const text = manager.export(approved.revision);
  assert.match(text, /Fresh cookies/);
  assert.match(text, /RM28\.00 per box of 10/);
  assert.match(text, /Mock images: pack, cookies/);
  const changed = manager.sync(listing({ productRevision: 2, priceSen: 3000 }));
  assert.equal(changed.approved, false);
  assert.match(changed.caption, /made to order/);
  assert.doesNotMatch(changed.caption, /Fresh cookies/);
  assert.throws(() => manager.export(approved.revision), /Stale/);
});

test("edits invalidate approval, and stale or invalid actions cannot export", () => {
  const manager = createCampaign();
  const draft = manager.sync(listing());
  const approved = manager.approve(draft.revision);
  const edited = manager.edit(approved.revision, { script: "Ask us for a box." });
  assert.equal(edited.approved, false);
  assert.throws(() => manager.export(approved.revision), /Stale/);
  assert.throws(() => manager.export(edited.revision), /approved/);
  assert.throws(() => manager.approve(draft.revision), /Stale/);
  assert.throws(() => manager.edit(edited.revision, { imageIds: ["unknown"] }), /Invalid/);
  assert.deepEqual(manager.sync(listing()).imageIds, []);
  const blank = manager.edit(manager.sync(listing()).revision, { caption: "  " });
  assert.throws(() => manager.approve(blank.revision), /blank/);
});
