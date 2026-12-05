# Trusted local seller onboarding

This slice records a seller's acceptance of an existing workspace and releases its first shop/product together. It does not establish ownership of a real merchant, grant membership, enroll an arbitrary Firebase user, or fetch a provider. Seller engineering owns the BFF, conversational screens and explicit review gesture.

## Isolated fixture

After migration 010, import `seedOnboarding(pool)` from `packages/business/dist/seed.js`, or run `node packages/business/dist/cli.js seed-onboarding`. It uses the existing fictional fixture IDs and membership mapping. The business starts unpublished, its first product pending_review, and the private product availability unknown. No shop shell or product is publicly visible. The sample HTML does not state availability; the seller must supply it before review.

The seed requires an empty business table on first use. It marks the isolated onboarding fixture and leaves all progress untouched on subsequent runs. It refuses to convert or reset an existing standard fixture. Normal `seed(pool)` and the standard product routes retain their prior behavior.

The local candidate uses PostgreSQL `127.0.0.1:57351/wakilku_onboarding` and frontend port 4320. These are same-machine integration addresses, not a cross-machine handoff. A teammate runs the supplied code/migrations/seed in their own environment. No production project or original 4317 storefront state is changed.

## Read and idempotent claim

Both methods use `/v1/seller/onboarding/claim` with the current seller bearer. POST accepts exactly `{}`. GET has no body. Both return the usual success/data/meta envelope with:

```js
{
  business_id,
  business: {id, status, revision},
  claimed, claimed_at, // boolean; ISO timestamp or null
  profile_draft_revision,
  products: [{
    product_id, status, expected_revision, draft_revision,
    missing_fields, // current completion requirements; ['availability'] or []
    import: { // or null when no saved import exists
      draft_revision, matches_current_draft,
      source: {kind, snapshot_id, url, sha256},
      imported_fields, retained_fields, missing_fields
    }
  }]
}
```

The illustration's `import` value is either null or the shown object. POST creates at most one actor/business claim, preserving its original claimed_at on concurrent/repeated calls. It checks live seller membership inside the transaction and never writes membership. Body identity fields are rejected. Another seller sees only their own business/products; buyers and revoked sessions are denied.

Progress comes from the scoped product/private draft and latest private import evidence at or before that draft revision. Evidence keeps its own revision; a later manual edit sets matches_current_draft false. It does not relabel old extraction as newly verified. New imports persist imported/retained/missing metadata atomically with their draft. Legacy ah-bakes-v1 evidence derives its known imported/retained field names; absent historical missing metadata remains null. Current product.missing_fields is computed from the current draft, so completing availability clears the current question without rewriting historical evidence.

## Exact first release

POST `/v1/seller/onboarding/review` accepts exactly:

```json
{
  "product_id": "00000000-0000-4000-8000-000000000002",
  "expected_business_revision": 1,
  "expected_revision": 1,
  "draft_revision": 3,
  "profile_draft_revision": 1
}
```

Use current counters from GET claim rather than these example numbers. The response adds business_id, approval_id, expires_at, full canonical business and product previews, location_visibility and `import:{draft_revision,source}`. These previews are still private; the response is not a publication result.

POST `/v1/seller/onboarding/confirm` takes the same five selection fields plus approval_id and confirmed:true, with Idempotency-Key. It returns `{business,product}` only after both are published in one transaction. The business and product revisions each increase by one. The product draft remains private state for later edits; the public reader uses the committed canonical rows.

Release requires the actor's claim and membership, persisted supported curated or live URL import evidence for this product/shop, known availability, private business/product statuses, exact business/product/profile-draft/product-draft revisions, safe reviewed profile links and shop-owned media. All shop product rows are locked, and any different already-published product blocks release so an unseen listing cannot become visible through the shop publication. The approval digest binds actor/shop, product ID, all counters, business/profile fields, ordered links/location visibility, product fields and source evidence.

T2's existing expiring approval store consumes that exact digest. Business publication, product publication, both audit records, replay result and business.published.v1/product.published.v1 outbox events commit together. Exact-key retries return the original result and never publish again; changed payloads with the same key fail. Outbox failure restores both private rows and the unconsumed approval. No external delivery or provider event is claimed.

Errors use the existing envelope: 401 for invalid/revoked sessions, 403 for buyers, 404 for a selected product outside the shop; 400 for malformed fields, missing explicit confirmation or onboarding_incomplete; 409 for stale revisions, invalid/expired approval, changed replay, onboarding_not_claimed, onboarding_import_required, onboarding_already_released or onboarding_unreviewed_publication. Reload/review again after a conflict. No claimed source observation can substitute for supported import evidence or seller membership.

## Verification

With Node 24 and a disposable local DATABASE_URL, run the business build, `node --test packages/business/integration/onboarding.mjs`, then the existing integration/catalogue/v1 checks. The new tests create fresh databases, exercise normal HTTP, restart the server with a new pool, and verify claim persistence, source revision/metadata, current completion, hidden public views, identity isolation, stale profile consent, unseen-published-product rejection, injected outbox rollback, concurrent confirmation replay, public RM28 plus reviewed links, and seed preservation after publication. A standard seeded database cannot be reset through seedOnboarding.

Runtime requires SELECT/INSERT on seller_onboarding_claims, current membership/business/product locks, private evidence/profile reads, existing T2 approval/replay/audit/outbox permissions, business/product UPDATE and both audit INSERTs. The marker table local_onboarding_fixture is operator-only. Firebase identity mapping remains the existing explicit operator mapping; no new authentication provider is introduced.

## Migration history

Main keeps 009 for product photos. Migration 010 adds onboarding, 011 adds order requests and 012 adds private source imports. A full migration checks the exact historical SHA-256 values used by the seller rehearsal before moving its onboarding and import ledger entries to 010 and 012. It then applies any missing SQL in the same transaction. A checksum conflict aborts the upgrade. Take a backup before upgrading a retained rehearsal database.
