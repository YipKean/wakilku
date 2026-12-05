import assert from "node:assert/strict";
import test from "node:test";
import { checkProductBudget } from "./budget.mjs";
import { seedCatalogue } from "./catalogue.mjs";

const catalogue = await seedCatalogue();
const listing = catalogue.products[0];
const request = { product_id: listing.id, quantity: 12, quantity_unit: "pieces", budget_sen: 5000 };

test("whole packs cover the requested pieces using the current published price", () => {
  const result = checkProductBudget(catalogue, request);
  assert.equal(result.pack_count, 2);
  assert.equal(result.pieces_supplied, 20);
  assert.equal(result.price_per_pack_sen, 2800);
  assert.equal(result.subtotal_sen, 5600);
  assert.equal(result.within_budget, false);
  assert.equal(result.over_budget_sen, 600);
  const updated = structuredClone(catalogue);
  updated.products[0].price_minor = 2500;
  assert.equal(checkProductBudget(updated, request).within_budget, true);
  updated.products[0].status = "unpublished";
  assert.deepEqual(checkProductBudget(updated, request), { status: "unavailable", product_id: listing.id });
});

test("inclusive and strict caps preserve sen precision at equality", () => {
  const twoBoxes = { ...request, quantity: 2, quantity_unit: "packs", budget_sen: 5600 };
  assert.equal(checkProductBudget(catalogue, twoBoxes).within_budget, true);
  const strict = checkProductBudget(catalogue, { ...twoBoxes, strict_budget: true });
  assert.equal(strict.within_budget, false);
  assert.equal(strict.over_budget_sen, 0);
  const subtotalOnly = checkProductBudget(catalogue, { ...twoBoxes, budget_sen: undefined });
  assert.equal(subtotalOnly.subtotal_sen, 5600);
  assert.ok(!("within_budget" in subtotalOnly));
});

test("rejects invalid quantities, malformed prices and unsafe totals", () => {
  for (const invalid of [
    { quantity: 0 }, { quantity: 1.5 }, { quantity: 1_000_001 }, { quantity_unit: "unknown" },
    { budget_sen: -1 }, { budget_sen: NaN }, { strict_budget: true, budget_sen: undefined },
  ]) assert.throws(() => checkProductBudget(catalogue, { ...request, ...invalid }));
  for (const bad of [
    { price_minor: null }, { price_minor: 1.5 }, { price_minor: Number.MAX_SAFE_INTEGER },
    { quantity_per_unit: 0 }, { quantity_per_unit: Number.MAX_SAFE_INTEGER }, { currency: "USD" },
  ]) {
    const broken = structuredClone(catalogue);
    Object.assign(broken.products[0], bad);
    assert.throws(() => checkProductBudget(broken, { ...request, quantity_unit: "packs" }));
  }
});
