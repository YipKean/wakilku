import assert from "node:assert/strict";
import { mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createImportReview } from "./import-review.mjs";

test("RM28 stays public and RM30 stays private until simulated confirmation", async (t) => {
  const review = createImportReview();
  t.after(() => review.close());
  const before = review.view();
  assert.equal(before.priceSen, 2800);
  assert.equal(before.proposedSen, 3000);
  assert.equal(before.unit, "box");
  assert.equal(before.quantityPerUnit, 10);
  assert.equal((await review.buyer())[0].price_minor, 2800);
  assert.equal(JSON.stringify(await review.buyer()).includes("3000"), false);

  const confirmed = review.confirm(before.revision, before.challenge);
  assert.equal(confirmed.priceSen, 3000);
  assert.equal(confirmed.productRevision, 2);
  assert.equal(confirmed.published, true);
  assert.equal((await review.buyer())[0].price_minor, 3000);
  const retry = review.confirm(before.revision, before.challenge);
  assert.equal(retry.replayed, true);
  assert.equal(retry.productRevision, 2);
});

test("edits stale the old challenge and require a fresh exact confirmation", async (t) => {
  const review = createImportReview();
  t.after(() => review.close());
  const first = review.view();
  const edited = review.edit(3100, first.revision);
  assert.throws(() => review.confirm(first.revision, first.challenge), { code: "stale_revision" });
  const editedAgain = review.edit(3000, edited.revision);
  assert.notEqual(editedAgain.challenge, edited.challenge);
  const confirmed = review.confirm(editedAgain.revision, editedAgain.challenge);
  assert.equal(confirmed.priceSen, 3000);
  assert.equal((await review.buyer())[0].price_minor, 3000);
});

test("rejected proposal withdrawal hides the product and an identical retry stays hidden", async (t) => {
  const review = createImportReview();
  t.after(() => review.close());
  assert.throws(() => createImportReview({ role: "buyer" }), /context is fixed/);
  const rejected = review.reject(review.view().revision);
  assert.equal(rejected.proposedSen, null);
  assert.equal(rejected.published, true);
  const withdrawn = review.withdraw(rejected.revision, rejected.challenge);
  assert.equal(withdrawn.published, false);
  assert.deepEqual(await review.buyer(), []);
  const retry = review.withdraw(rejected.revision, rejected.challenge);
  assert.equal(retry.replayed, true);
  assert.deepEqual(await review.buyer(), []);
});

test("export is atomically readable by T3's configured catalogue reader", async (t) => {
  const review = createImportReview();
  t.after(() => review.close());
  const before = review.view();
  const dir = await mkdtemp(join(tmpdir(), "wakilku-review-export-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "catalogue.json");
  async function exportAndSearch() {
    await writeFile(path + ".next", JSON.stringify(review.exportCatalogue()));
    await rename(path + ".next", path);
    const script = `import {readCatalogue,search} from ${JSON.stringify(new URL("../buyer-agent/catalogue.mjs", import.meta.url).href)}; const c=await readCatalogue(); process.stdout.write(JSON.stringify(search(c,{query:"cookies",area:"Puchong"})));`;
    const child = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
      encoding: "utf8",
      env: { WAKILKU_CATALOGUE_FILE: path },
    });
    assert.equal(child.status, 0, child.stderr);
    return JSON.parse(child.stdout);
  }
  assert.equal((await exportAndSearch())[0].price_minor, 2800);
  review.confirm(before.revision, before.challenge);
  const [result] = await exportAndSearch();
  assert.equal(result.product_id, before.productId);
  assert.equal(result.price_minor, 3000);
  assert.equal(result.unit, "box");
  assert.equal(result.quantity_per_unit, 10);
  assert.equal(result.availability, "made_to_order");
  const published = review.view();
  review.withdraw(published.revision, published.challenge);
  assert.deepEqual(await exportAndSearch(), []);
});
