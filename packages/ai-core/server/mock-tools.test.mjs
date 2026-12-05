import assert from "node:assert/strict";
import test from "node:test";
import { createMockRunner } from "./mock-tools.mjs";

test("only scoped mock search is enabled even if a caller claims to be a seller", () => {
  let calls = 0;
  const search = (input) => {
    calls++;
    assert.equal(input.business_id, "shop");
    return [];
  };
  for (const role of ["seller", "buyer", "onboarding"]) {
    const run = createMockRunner({ role, shopId: "shop" }, search);
    for (const name of ["publish_product", "new_tool", "create_product_draft", "contact_seller"]) {
      assert.throws(() => run(name, { role: "seller" }), /denied/);
    }
  }
  const run = createMockRunner({ role: "buyer", shopId: "shop" }, search);
  assert.throws(() => run("search_products", { query: "", business_id: "other" }), /invalid/);
  assert.equal(calls, 0);
  assert.deepEqual(run("search_products", { query: "cookies" }), []);
  const foreign = createMockRunner({ role: "buyer", shopId: "shop" }, () => [{ business_id: "other" }]);
  assert.throws(() => foreign("search_products", { query: "cookies" }), /invalid_projection/);
});
