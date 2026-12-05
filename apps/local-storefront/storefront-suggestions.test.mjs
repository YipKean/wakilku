import test from "node:test";
import assert from "node:assert/strict";
import { storefrontSuggestions } from "./storefront-suggestions.mjs";

const business = { id: "shop", name: "Shop", description: "Freshly roasted coffee",
  service_area: "Penang", links: [{ label: "Order", url: "https://merchant.test/order" }] };
const product = { business_id: "shop", status: "published", name: "Blend",
  description: "Medium roast", unit: "bag", quantity_per_unit: 1 };

test("only visible listings for this shop contribute to suggestions", () => {
  assert.deepEqual(storefrontSuggestions({ business, products: [product] }), []);
  assert.deepEqual(storefrontSuggestions({ business, products: [
    { ...product, business_id: "other" }, { ...product, status: "draft" }
  ] }), ["catalogue"]);
});

test("identifies missing or duplicated facts once and drops a suggestion when fixed", () => {
  const incomplete = { ...business, description: " SHOP ", service_area: "",
    links: [{ label: "Contact", url: "https://example.com/contact" }] };
  const listing = { ...product, description: "Blend", unit: "", quantity_per_unit: null };
  assert.deepEqual(storefrontSuggestions({ business: incomplete, products: [listing, listing] }),
    ["description", "productDetails", "productUnits", "shopLinks", "serviceArea"]);
  assert.deepEqual(storefrontSuggestions({ business, products: [listing] }), ["productDetails", "productUnits"]);
  assert.deepEqual(storefrontSuggestions({ business, products: undefined }), []);
});
