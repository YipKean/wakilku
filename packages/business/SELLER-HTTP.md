# Local seller confirmation and PostgreSQL MCP

This demo wires T2's actual sellerConfirmation handler and catalogueApprovals port to T1 HTTP routes. A provisioned fictional session supplies server-side identity. T3's existing PostgreSQL MCP mode reads the resulting publication on each call. There is no identity provider, password login, browser UI or production authentication claim.

## Start a fresh local demo

Use Node 24 for the full buyer integration suite (it imports node:sqlite). Use a new Compose project name if you already changed the seed records in another rehearsal. Only one project can use port 55439 at a time.

```sh
docker compose -p wakilku-seller-demo -f packages/business/compose.yaml up -d --wait
export DATABASE_URL=postgres://postgres@127.0.0.1:55439/wakilku_t1
npm --prefix packages/business ci
npm --prefix primitives/link-import ci
npm --prefix packages/buyer-agent ci
npm --prefix packages/business run migrate
npm --prefix packages/business run seed
mkdir -p packages/business/.demo
node packages/business/local-session.mjs seller packages/business/.demo/seller.curl
npm --prefix packages/business run seller:start
```

Keep the seller terminal open. The server listens only on 127.0.0.1:8790. The operator creates the session file; there is no unauthenticated session creation route. Provisioning accepts only seller, buyer or other-seller fictional personas and requires their seeded database membership. Files are created with mode 0600 and cannot overwrite an existing file.

The token is random, stored only as a SHA-256 digest in PostgreSQL, and expires after one hour. The raw token is in the ignored curl config, not in source, logs or command-line arguments. Choose a fresh filename when provisioning again. Revoking local_demo_sessions.revoked_at or expiring the row denies subsequent requests. Membership is reloaded by the session resolver and again inside the catalogue transaction.

## Review, then explicitly publish

From another terminal at the repository root:

```sh
curl --fail-with-body --config packages/business/.demo/seller.curl \
  -H 'Content-Type: application/json' \
  --data '{"action":"publish","expected_revision":1,"draft_revision":1}' \
  http://127.0.0.1:8790/v1/products/00000000-0000-4000-8000-000000000002/review \
  > packages/business/.demo/review.json
cat packages/business/.demo/review.json
```

Review the returned name, 2800 MYR sen, box/10 and made_to_order availability. Nothing is published yet. After deciding to confirm those exact fields, build and submit the request:

```sh
python3 - <<'PY'
import json
from pathlib import Path
folder = Path('packages/business/.demo')
card = json.loads((folder / 'review.json').read_text())['data']
body = {key: card[key] for key in ['approval_id', 'expected_revision', 'draft_revision']}
body['confirmed'] = True
(folder / 'confirm.json').write_text(json.dumps(body))
PY
curl --fail-with-body --config packages/business/.demo/seller.curl \
  -H 'Content-Type: application/json' -H 'Idempotency-Key: seller-publish-1' \
  --data-binary @packages/business/.demo/confirm.json \
  http://127.0.0.1:8790/v1/products/00000000-0000-4000-8000-000000000002/publish
```

The product returns canonical ID ending 0002 and revision 2. Repeating that exact request with the same key returns the same result without another event. Changed data with that key fails. Challenges expire after T2's five-minute local-demo lifetime. A stale challenge requires a new review.

## Read through the real T3 MCP server

Create a view-only fictional database login once on this fresh cluster:

```sh
docker compose -p wakilku-seller-demo -f packages/business/compose.yaml exec -T catalogue-db \
  psql -U postgres -d wakilku_t1 -v ON_ERROR_STOP=1 \
  -c 'CREATE ROLE wakilku_buyer_read LOGIN;' \
  -c 'GRANT SELECT ON published_businesses,published_catalogue TO wakilku_buyer_read;'
DATABASE_URL=postgres://wakilku_buyer_read@127.0.0.1:55439/wakilku_t1 \
  WAKILKU_CATALOGUE_MODE=postgres \
  WAKILKU_BUSINESS_ID=00000000-0000-4000-8000-000000000001 \
  WAKILKU_CATALOGUE_FILE= \
  npm start --prefix packages/buyer-agent
```

Use the existing MCP client with http://127.0.0.1:8787/mcp. The integration test exercises initialize and tools/call over real HTTP. A search returns RM28 per box of 10 after publication. The login has no SELECT grant on products, drafts, approvals or session tables. Trust authentication remains restricted to this loopback fictional container.

## Withdraw

Request a new review with action withdraw, expected_revision 2 and draft_revision 1. Review it, create a confirmation body exactly as above, and POST it to the same product's /unpublish route with a new Idempotency-Key, for example seller-withdraw-1. If a private edit advanced the draft revision, use that current revision instead.

The next MCP read returns no product. Replaying the earlier publication command returns its historical result but never republishes the product. Stopping the HTTP/MCP processes and restarting them does not reset PostgreSQL records.

## Request boundaries

### Local storefront reads and edits

The following additive routes were agreed with Seller engineering for the seeded listing:

- GET /v1/seller/products/{id} requires the existing verified bearer session and seller membership. Its success-envelope data is `{ product: Product, draft: { revision, data: Product } }`. The two records come from one transaction. Use product.revision for expected_revision and draft.revision for draft_revision; draft.data.revision is not the private draft counter.
- PUT /v1/seller/products/{id}/draft requires the same session and takes exactly `{ draft_revision, fields: Editable }`. It delegates to Catalogue.saveDraft and returns `{ revision, data }` in the success envelope. Fields are the complete editable set, not an arbitrary patch. Stale revisions return 409. A save never updates the public product. A repeated save with an old revision returns 409, so reload before retrying.
- GET /v1/public/businesses/{id}/catalogue requires no seller session. It returns `{ businesses, products }` from the current validated public projection. A private/withdrawn product is absent; an unpublished business yields two empty arrays. The shop ID is a selector for already-public content, not a grant of seller access.

All responses remain no-store. Private buyer, other-shop and missing-session requests are denied. The frontend's server keeps the provisioned bearer private and protects its browser-facing mutations. It can proxy these routes; no database credentials or bearer token belong in browser assets. Review/publish/unpublish paths and bodies remain unchanged.

### Import the explicit Ah Bakes sample

PM and Seller engineering approved this separate local walkthrough capability on 5 December 2026. POST `/v1/seller/products/{id}/import` accepts exactly `{"draft_revision":1,"source_url":"https://ah-bakes.example/","snapshot_id":"ah-bakes-v1"}` with the same seller bearer. The UI must identify this as a fictional sample snapshot; the URL is its source identity, not a network destination. Arbitrary URLs, HTML, paths and snapshots are not accepted. Unsupported sources return 400 `unsupported_source`; offer manual entry.

The seller API checks access to the target draft and its revision before screening the bundled `fixtures/ah-bakes-v1.html`. Set `WAKILKU_DECISION_EXTERNAL_TOKEN` in the seller API and Decision API environments. A hold or service outage returns 422 `import_held`. A block returns 403 `import_blocked`. Both stop before the draft transaction and evidence write. [Import setup and limits](../../primitives/link-import/README.md)

After clearance, the extractor imports name, integer-sen price and unit into the selected product's private draft. It retains the description, category, currency, pack quantity, media, tags and availability for seller review. The transaction rechecks ownership and revision before saving. The response data is `{draft:DraftResponse,source:{kind:'curated_snapshot',snapshot_id,url,sha256},imported_fields,missing_fields,retained_fields}`.

The draft revision and private evidence (source hash, extracted values, methods and excerpts) commit atomically. Stale retries return 409 and create no duplicate evidence. Buyer and other-shop requests fail. Existing public product values stay unchanged; publication still uses the existing exact-revision review and confirmation. The same canonical product UUID is preserved. Migration 004 adds `private_import_evidence` and `rehearsal_profile_history`; neither appears in public projections. A limited seller runtime needs INSERT on private_import_evidence in addition to existing grants. The administrative helper uses separate migration/operator privileges. No new public or buyer grant is required.

### Clean the rehearsal business labels

Fresh seed now uses Ah Bakes / Home bakery / Contact seller, retaining fictional provenance in the fixture files and this runbook. To clean an existing dedicated local rehearsal DB after migration 004, with DATABASE_URL already set:

```sh
npm --prefix packages/business run migrate
WAKILKU_DEDICATED_REHEARSAL_DB=yes node packages/business/rehearsal-profile.mjs
```

The helper requires a loopback `wakilku_` database and explicit rehearsal flag. It locks the canonical business, compares its entire JSON with the original fixture or the exact prior cleaned revision-2 profile, saves that old JSON in private history and increments the business revision. The prior revision-2 profile becomes revision 3 with description “Home bakery”, avoiding a repeated locality. Changed merchant rows and already-clean rows are skipped. It never resets the database, changes a product, alters its approval history or publishes a private draft. Only run on the dedicated rehearsal database; no presenter reset is needed.

The separate [private real-source observation path](SOURCE-OBSERVATIONS.md) reads PM's Lavaa dataset. It is not part of Ah Bakes, seller membership or the confirmed catalogue.

POST /v1/products/{id}/review accepts only action, expected_revision and draft_revision. POST /publish and /unpublish accept only approval_id, expected_revision, draft_revision and confirmed=true, plus an Idempotency-Key header. Actor, shop and role fields in the body are rejected. X-Request-ID is generated server-side. Responses use the seed success/error envelope, no-store caching and generic messages for unexpected database errors.

The session uses an explicit Authorization bearer header, never cookies or URL tokens. Browsers do not attach it automatically. No CORS access is granted; foreign Origin and cross-site fetch requests are rejected. This avoids ambient-cookie CSRF for this demo. The default permitted browser origin is http://127.0.0.1:8790. A future cookie/session UI requires its own reviewed CSRF design. Confirmation routes are not registered as model-callable tools; confirmed=true records the explicit request but cannot prove a human operated an arbitrary HTTP client.

## Verification and ownership

```sh
export DATABASE_URL=postgres://postgres@127.0.0.1:55439/wakilku_t1
npm --prefix packages/business run typecheck
npm --prefix packages/business test
npm --prefix packages/business run test:integration
node --test packages/buyer-agent/integration/postgres.mjs
```

The buyer permission tests in `test:integration` set both Decisions probabilities to zero. They run cleared turns through the buyer MCP server and use a buyer session for direct requests to the seller API. Search returns the published RM28 listing while the seller has a private RM30 edit. Draft reads and publication requests receive HTTP 403, including a publish request carrying a current seller approval.

The new suite checks a clean database and an upgrade from tracked migration 001, checksum mismatch rejection, real HTTP session expiry/revocation/membership, buyer and cross-shop denial, body-identity injection, request origins, expired/stale challenges, concurrent confirmation/replay, transaction rollback and current T3 MCP publication/withdrawal. PostgreSQL is real; persona provisioning is deliberately fictional.

Migration 002 is byte-for-byte T2's proposed catalogue-approvals.sql. Migration 003 adds the local demo session store and revokes PUBLIC privileges on both private tables. Existing tracked 001 databases upgrade without changing their records. An untracked manually installed approval table is not silently adopted; migrate that test setup through its owning lane.

The earlier T2 duplicate-table setup failure was corrected by its owner. The HTTP integration suite exercises the actual T2 handler and port.

Human approval remains necessary before production identity/session policy, approval retention/expiry and the shared interface freeze. None blocks this local fictional demo. Stop the local servers with Ctrl-C and stop the database with the matching Compose project; its volume is retained.

## Catalogue fields and relationships

The exported wire DTOs and response validators live in [dto.ts](dto.ts). The [model](model.ts) defines Product and derives Editable from its writable keys. Both use the [seed schemas](../../agamennon-codex/contracts/schemas/) for field validation.

| Entry point | Input | Returned data and storage |
|---|---|---|
| Catalogue.getDraft | Server context and product UUID | DraftResponse contains product_drafts.revision and data (Product). product_drafts.product_id references products.id. |
| Catalogue.saveDraft | Same scope, expected draft revision and Editable | Returns the updated DraftResponse. The private draft revision advances independently of the product revision. |
| POST review | ReviewRequest selects publish or withdraw and supplies both revisions | ReviewResponse contains approval_id, expires_at, product_id, action, both revisions and fields (Product). The approval row binds the seller, business, product, action, revisions and content through a digest. |
| POST publish or unpublish | ConfirmationRequest and Idempotency-Key | ConfirmationResponse is the committed Product. products, catalogue_audit, catalogue_outbox and command_results change in one transaction. A replay returns the recorded result. |
| Catalogue.readPublished | Business UUID | PublishedCatalogue contains businesses and products arrays from published_businesses and published_catalogue. Products join their published shop on business_id. The dot PostgreSQL reader consumes this snapshot. |

Editable requires name, description, category, price_minor, currency, unit, quantity_per_unit, media, tags and availability. Each media item has an asset_id and type. Publication checks the asset against owned_assets for the same business. Product adds id, business_id, status, revision, created_at and updated_at. The session and memberships supply seller identity and shop scope.

For the [Matcha Cookies fixture](../../agamennon-codex/contracts/fixtures/product.json), price_minor 2800 and currency MYR mean RM28 per box. quantity_per_unit 10 describes the contents of one box. Ah Bakes starts with a published business and a private pending_review product. The review request above returns the draft at revision 1. On first publication the public snapshot includes the same product UUID at revision 2. Withdrawal removes it from subsequent snapshots.

### Planned commerce

Buyer offers, price tiers, stock counts, quotes, carts, orders, payments and delivery rules have no tables or DTOs in this catalogue implementation. The made_to_order availability value describes the listing. It makes no delivery commitment.

## Telegram listing photos

Migration 009 adds private image storage. A seller with an existing product stages one JPEG with `POST /v1/seller/products/{product_id}/photos`. Send the file bytes as `image/jpeg`, a seller bearer session, the current `X-Draft-Revision` and a UUID `Idempotency-Key`. The ordinary success envelope returns `data.asset_id` and `data.draft_revision`. Staging leaves the draft and live listing unchanged.

Keep the original key and revision when retrying the same upload. A different product, file or revision under the same key returns 409. An expired upload needs a new key and a fresh review. The server accepts up to 8 MiB and 25 megapixels, corrects orientation, strips metadata, and stores a JPEG up to 2560 pixels on its longest side. An unattached file expires after 24 hours. The server clears expired bytes on startup and hourly. Replay records retain the key and digest.

Include the returned UUID as the cover image in the usual draft save. The first attachment belongs to its shop, product and source draft revision. A previously attached photo may be restored on the same product within retention. Preserve other media entries and all unrelated fields. The existing review and publish operations remain responsible for buyer visibility.

To preview the current private draft photo after restarting the bot, use the seller session with `GET /v1/seller/products/{product_id}/photos/{asset_id}`. The server returns the exact JPEG in that product's draft, or 204 for a legacy owned image reference with no uploaded bytes. An unattached upload or a photo missing from the current draft returns 404.

For a product image listed in the public catalogue, a buyer can read the JPEG without a token. Substitute the catalogue host and the three published UUIDs in this example.

```sh
curl --fail --output cover.jpg \
  "$CATALOGUE_ORIGIN/v1/public/businesses/$SHOP_ID/products/$PRODUCT_ID/photos/$ASSET_ID"
```

The route checks current shop and product publication and exact media membership on every read. It sends `Cache-Control: no-store`. A private upload, withdrawn product, hidden shop, or legacy UUID without stored bytes returns 404. The demo seller server binds to loopback. A teammate on another machine needs a reachable public read proxy for these GET routes. Keep the seller bearer and private write routes on the seller side.

## Multiple products in one shop

An authenticated seller can list the active shop’s products with `GET /v1/seller/products`. To add another product, send the editable product fields and an `Idempotency-Key` to `POST /v1/seller/products`. The server takes the shop from the session, saves a private draft and returns its product ID and draft revision. Repeating the same request with the same key returns the original product. Each product uses the existing review and publish routes independently.
