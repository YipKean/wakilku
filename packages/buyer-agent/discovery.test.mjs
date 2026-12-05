import assert from "node:assert/strict";
import test from "node:test";
import { searchForBuyer } from "./product-fit.mjs";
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

test("conversational searches rank an exact product ahead of a cheaper description match", async () => {
  const catalogue = await seedCatalogue();
  const brownie = catalogue.products.find(row => row.name.includes("Brownies"));
  brownie.description = "Brownies with matcha cookie crumbs.";
  const query = "Search me any delicious matcha cookies";
  assert.deepEqual(search(catalogue, {query}).map(p => p.name), ["Matcha Cookies", brownie.name]);
  assert.equal(search(catalogue, {query, limit: 1, offset: 1})[0].product_id, brownie.id);
  assert.deepEqual(search(catalogue, {query: "matcha cookies gluten free"}), []);
});

test("quantity and budget select the lowest eligible whole-pack cost before pagination", async () => {
  const catalogue = await seedCatalogue();
  const matcha = catalogue.products[0];
  const picks = args => searchForBuyer(catalogue,{query:"bakery",area:"Puchong",limit:1,...args});
  // Matcha is outside the first three listings by single-pack price.
  const ten = picks({quantity:10,quantity_unit:"pieces"});
  assert.equal(ten.products[0].name,"Almond Biscotti");
  assert.equal(ten.products[0].quote.subtotal_sen,2600);
  catalogue.products.find(p=>p.name==="Almond Biscotti").status="unpublished";
  assert.equal(picks({quantity:10,quantity_unit:"pieces"}).recommended_product_id,matcha.id);
  assert.equal(picks({budget_sen:1800}).products[0].name,"Butter Croissants");
  assert.equal(picks({budget_sen:1800,strict_budget:true}).recommended_product_id,undefined);
  assert.equal(picks({quantity:6,quantity_unit:"pieces",budget_sen:2400}).products[0].name,"Dark Chocolate Brownies");
  assert.equal(picks({quantity:6,quantity_unit:"pieces",budget_sen:2399}).recommended_product_id,undefined);
  const brownie = catalogue.products.find(p=>p.name==="Dark Chocolate Brownies");
  brownie.stock_quantity=0;
  assert.equal(picks({quantity:6,quantity_unit:"pieces",budget_sen:2400}).recommended_product_id,undefined);
  brownie.stock_quantity=null;
  brownie.availability="out_of_stock";
  assert.equal(picks({quantity:6,quantity_unit:"pieces",budget_sen:2400}).recommended_product_id,undefined);
  assert.equal(picks({area:"Cheras",budget_sen:3000}).products.length,0);
});

test("the cookie demo serves six distinct matches in two numbered pages and compares whole boxes", async () => {
  const catalogue = await seedCatalogue({cookieVariants:true});
  const filters = {query:"matcha cookies",area:"Puchong"};
  const first = searchForBuyer(catalogue,filters);
  const next = searchForBuyer(catalogue,{...filters,offset:first.next_offset});
  assert.deepEqual([first.products.length,first.next_offset,next.products.length,next.next_offset],[3,3,3,null]);
  assert.equal(new Set([...first.products,...next.products].map(p => p.product_id)).size,6);
  const request = { ...filters, quantity: 12, quantity_unit: "pieces", budget_sen: 5000 };
  const fit = searchForBuyer(catalogue, request);
  const more = searchForBuyer(catalogue, { ...request, offset: fit.next_offset });
  assert.deepEqual(fit.products.map(p => [p.name, p.quote.subtotal_sen]), [
    ["Almond Matcha Cookies", 3200], ["Sesame Matcha Cookies", 3600], ["Matcha Crinkle Cookies", 4400],
  ]);
  assert.deepEqual(more.products.map(p => [p.name, p.quote.subtotal_sen]), [
    ["White Chocolate Matcha Cookies", 4800], ["Cocoa Swirl Matcha Cookies", 5200], ["Matcha Cookies", 5600],
  ]);
  assert.equal(fit.recommended_product_id, fit.products[0].product_id);
  assert.equal(more.next_offset, null);
  const under = searchForBuyer(catalogue, { ...request, budget_sen: 3200, strict_budget: true });
  assert.equal(under.recommended_product_id, undefined);
  assert.equal(under.products[0].quote.within_budget, false);

  catalogue.products.find(p => p.name === "Sesame Matcha Cookies").stock_quantity = 1;
  const limited = searchForBuyer(catalogue, request);
  assert.deepEqual(limited.products.map(p => p.quote.subtotal_sen), [3200, 4400, 4800]);
});
