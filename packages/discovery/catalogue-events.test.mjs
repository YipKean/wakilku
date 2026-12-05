import assert from "node:assert/strict";
import test from "node:test";
import { seedCatalogue } from "../buyer-agent/catalogue.mjs";
import { discoveryEventHandler } from "./catalogue-events.mjs";

const fixture = await seedCatalogue();
const businessId = fixture.businesses[0].id;
const productId = fixture.products[0].id;
const publication = {
  source: "business-service", schema_version: 1, event_type: "product.published.v1",
  business_id: businessId, data: { product_id: productId, revision: 2 },
};

test("unknown type, version, producer or shop has no effect; invalid scoped payload is rejected", async () => {
  const neverRead = { readPublished() { assert.fail("Unexpected catalogue read"); } };
  const receive = discoveryEventHandler(businessId, neverRead);
  for (const change of [{ event_type: "business.updated.v1" }, { schema_version: 2 },
    { source: "elsewhere" }, { business_id: productId }]) {
    assert.deepEqual(await receive({ ...publication, ...change }), { action: "ignore" });
  }
  await assert.rejects(receive({ ...publication, data: { product_id: "bad", revision: 2 } }), /Invalid/);
});

test("both event types consult the current shop; failure propagates for dispatcher retry", async () => {
  const current = structuredClone(fixture);
  const reader = { async readPublished(scope) { assert.equal(scope, businessId); return current; } };
  const receive = discoveryEventHandler(businessId, reader);
  const oldWithdrawal = { ...publication, event_type: "product.unpublished.v1" };
  const candidate = await receive(oldWithdrawal);
  assert.equal(candidate.action, "candidate");
  assert.equal(candidate.listing.product_id, productId);
  current.products[0].price_minor = 3100;
  assert.equal((await receive(publication)).listing.price_minor, 3100);
  current.businesses[0].status = "unpublished";
  assert.deepEqual(await receive(publication), { action: "remove", business_id: businessId, product_id: productId });
  reader.readPublished = async () => { throw new Error("Unavailable"); };
  await assert.rejects(receive(publication), /Unavailable/);
});
