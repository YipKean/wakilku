import assert from "node:assert/strict";
import test from "node:test";
import { search, seedCatalogue } from "./catalogue.mjs";

test("finds a published listing from mixed Malay and English product terms", async () => {
  const catalogue = await seedCatalogue();
  const filters = { area: "Puchong", max_price_sen: 2500, availability: "in_stock" };
  const products = search(catalogue, { ...filters, query: "brownie coklat" });
  assert.deepEqual(products.map(product => product.name), ["Dark Chocolate Brownies"]);
  assert.deepEqual(search(catalogue, { ...filters, query: "brownie coklat", max_price_sen: 2399 }), []);
  assert.deepEqual(search(catalogue, { query: "kek pisang" }).map(product => product.name), ["Banana Loaf"]);
  catalogue.businesses[0].service_area = "Taman Coklat";
  assert.deepEqual(search(catalogue, { query: "brownies", area: "Taman Chocolate" }), []);
});
