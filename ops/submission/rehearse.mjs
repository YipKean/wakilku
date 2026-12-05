import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, writeFile, rename } from "node:fs/promises";
import { runBuyerJourney } from "../../packages/buyer-agent/integration/submission-journey.mjs";

// The smoke test always uses the loopback stack and the checked-in fictional seller/product.
const base = "http://127.0.0.1:4317";
const fixture = JSON.parse(await readFile(new URL("../../agamennon-codex/contracts/fixtures/product.json", import.meta.url)));
const shopPath = "/api/shops/" + fixture.business_id;
const saved = new URL("../../.local/submission/last-rehearsal.json", import.meta.url);
const mode = process.argv[2];
assert.ok([undefined, "--publish-fixture", "--check-saved"].includes(mode), "Use --publish-fixture, --check-saved, or no argument");

async function api(path, { body, cookie, key, expected = 200 } = {}) {
  const response = await fetch(base + path, {
    method: body === undefined ? "GET" : "POST", redirect: "error", signal: AbortSignal.timeout(10000),
    headers: { origin: base, ...(body !== undefined && { "content-type": "application/json" }),
      ...(cookie && { cookie }), ...(key && { "idempotency-key": key }) },
    body: JSON.stringify(body),
  });
  const json = await response.json();
  assert.equal(response.status, expected, `${path}: ${json.error?.code ?? response.status}`);
  return { data: json.data, cookie: response.headers.getSetCookie()[0]?.split(";")[0] };
}

async function login() {
  // This is the Google identity fixture used by the local Firebase Auth Emulator.
  const profile = { sub: "wakilku-demo-seller", email: "seller@ah-bakes.example", email_verified: true, name: "Ah Bakes Seller" };
  const id = [{ alg: "none", typ: "JWT" }, profile].map(value => Buffer.from(JSON.stringify(value)).toString("base64url")).join(".") + ".";
  const response = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=demo-wakilku", {
    method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(5000),
    body: JSON.stringify({ postBody: new URLSearchParams({ id_token: id, providerId: "google.com" }).toString(),
      requestUri: base, returnSecureToken: true }),
  });
  assert.equal(response.status, 200, "Local Firebase seller sign-in failed");
  const { idToken } = await response.json();
  const { cookie } = await api("/api/google-login", { body: { idToken } });
  assert.ok(cookie, "Missing seller session");
  return cookie;
}

async function publishedListing(cookie) {
  const { data: owner } = await api("/api/owner", { cookie });
  let { data: publicShop } = await api(shopPath);
  if (!publicShop.products.some(p => p.id === fixture.id)) {
    assert.equal(mode, "--publish-fixture", "First run: review the fictional listing in /owner or run with --publish-fixture");
    assert.equal(owner.product.status, "pending_review");
    assert.equal(owner.product.revision, 1);
    assert.equal(owner.draft.revision, 1, "A seller has edited this draft. Use the owner review screen.");
    const { data: review } = await api("/api/review", { cookie, body: { action: "publish",
      expected_revision: owner.product.revision, draft_revision: owner.draft.revision } });
    const expected = { ...fixture, status: "pending_review" };
    assert.deepEqual(review.fields, expected, "Only the exact checked-in demo listing may be confirmed");
    const body = { approval_id: review.approval_id, expected_revision: review.expected_revision,
      draft_revision: review.draft_revision, confirmed: true };
    const key = randomUUID();
    const { data: published } = await api("/api/publish", { cookie, key, body });
    assert.deepEqual((await api("/api/publish", { cookie, key, body })).data, published);
    ({ data: publicShop } = await api(shopPath));
    console.log("PASS private fixture → exact seller review → publish and idempotent retry");
  }
  const item = publicShop.products.find(p => p.id === fixture.id);
  assert.equal(item?.business_id, fixture.business_id);
  assert.equal(item.price_minor, 2800, "Use the RM28 fictional fixture for this rehearsal");
  assert.equal(item.quantity_per_unit, 10);
  assert.equal(item.unit, "box");
  return item;
}

async function run(cookie) {
  const item = await publishedListing(cookie);
  const buyer = await runBuyerJourney({ productId: item.id, query: "matcha cookies", area: "Puchong", pieces: 12, budgetSen: 5000 });
  assert.equal(buyer.subtotal_sen, 5600);
  console.log("PASS MCP search → select → two boxes at RM56 → consented pickup enquiry and retry");
  const { data: inbox } = await api("/api/enquiries", { cookie });
  assert.equal(inbox.entries.filter(row => row.request_id === buyer.request_id).length, 1);
  const handle = "/api/enquiries/" + buyer.request_id + "/handle";
  const { data: handled } = await api(handle, { cookie, body: {} });
  assert.ok(handled.handled_at);
  assert.deepEqual((await api(handle, { cookie, body: {} })).data, handled);
  console.log("PASS owner saw one receipt and marked it handled");

  const guest = (await api(shopPath + "/buyer-session", { body: {} })).cookie;
  assert.ok(guest, "Missing shop-scoped guest session");
  const contact = { name: "Demo Buyer", destination: "buyer@wakilku.example" };
  const body = { product_id: item.id, expected_revision: item.revision, quantity: 2, confirmed: true, contact };
  const key = randomUUID();
  const orders = shopPath + "/orders";
  const { data: order } = await api(orders, { body, key, cookie: guest });
  assert.deepEqual([order.status, order.quantity, order.total_minor, order.currency], ["requested", 2, 5600, "MYR"]);
  assert.deepEqual((await api(orders, { body, key, cookie: guest })).data, order);
  assert.deepEqual((await api(orders + "/" + order.id, { cookie: guest })).data, order);
  assert.deepEqual((await api("/api/orders/" + order.id, { cookie })).data, order);
  assert.deepEqual(order.contact, contact);
  const { data: sellerOrders } = await api("/api/orders", { cookie });
  const entry = sellerOrders.order_requests.find(row => row.id === order.id);
  assert.ok(entry && !("contact" in entry), "Contact details belong in the private order detail");
  console.log("PASS confirmed guest request → one RM56 receipt visible to the buyer and seller");
  const result = { product_id: item.id, product_revision: item.revision, enquiry_request_id: buyer.request_id,
    handled_at: handled.handled_at, order_request_id: order.id, total_minor: order.total_minor, status: order.status };
  const temp = new URL("./" + randomUUID() + ".tmp", saved);
  await writeFile(temp, JSON.stringify(result, null, 2) + "\n", { mode: 0o600 });
  await rename(temp, saved);
  return result;
}

async function verifySaved(cookie) {
  const result = JSON.parse(await readFile(saved));
  const { data: order } = await api("/api/orders/" + result.order_request_id, { cookie });
  assert.deepEqual([order.status, order.product_id, order.total_minor], ["requested", result.product_id, 5600]);
  let cursor, entry;
  do {
    const { data } = await api("/api/enquiries" + (cursor ? "?before=" + cursor : ""), { cookie });
    entry = data.entries.find(e => e.request_id === result.enquiry_request_id);
    cursor = data.next_before;
  } while (!entry && cursor);
  assert.equal(entry?.handled_at, result.handled_at);
  const { data } = await api(shopPath);
  assert.ok(data.products.some(p => p.id === result.product_id && p.revision === result.product_revision));
  console.log("PASS saved publication, PostgreSQL order request and handled SQLite enquiry");
  return result;
}

const cookie = await login();
try {
  await api("/api/enquiries", { expected: 401 });
  console.log("PASS local Firebase seller sign-in and private inbox access check");
  console.log(JSON.stringify(mode === "--check-saved" ? await verifySaved(cookie) : await run(cookie), null, 2));
} finally {
  await api("/api/logout", { cookie, body: {} });
}
