# Seller-managed profile links (review candidate)

T1 owns persistence and authorization; Seller engineering owns the editor, review gesture and BFF. The agreed additive routes below use the existing verified seller session. They change only the authenticated business's links after explicit confirmation. Public catalogue v1 and canonical business.links stay unchanged. No source-observation merchant becomes an owned shop.

| Route | Request | Standard envelope data |
| --- | --- | --- |
| GET /v1/seller/business/profile | No body | `{business, draft:{revision,links,location_visibility}}` |
| PUT /v1/seller/business/profile/draft | `{draft_revision,links,location_visibility}` | `{revision,links,location_visibility}` |
| POST /v1/seller/business/profile/review | `{expected_revision,draft_revision}` | `{approval_id,expires_at,business_id,expected_revision,draft_revision,links,location_visibility}` |
| POST /v1/seller/business/profile/confirm | `{approval_id,expected_revision,draft_revision,confirmed:true}`, plus Idempotency-Key header | Canonical business with updated links/revision |

`expected_revision` is the canonical business revision. Draft revision starts at 1 and increments on each save; saving creates no public changes. Array position is display order. Removing a link means omitting it from the next draft. There is a maximum of 50 links with labels of 1–160 characters. Each link is exactly `{kind,label,url}`. Unexpected fields, including client actor/business identities, are rejected.

Canonical kinds remain social, website, marketplace, contact and custom. UI messaging/contact maps to contact; maps/booking/other maps to custom. These labels do not verify platform ownership. The service adds no social handles or default destinations. Description and service-area suggestions remain informational; this slice provides no edits for those fields.

URLs must be external HTTPS, without embedded credentials, literal IPs, local hostnames or nonstandard ports. Whitespace-only labels and duplicate URL targets are rejected. The synthetic walkthrough can manually use reserved example.com URLs with clearly sample labels; no real handle is invented. New Linktree/linktr.ee destinations and their subdomains are rejected in profile drafts/review. Existing records remain readable until the seller replaces them.

`location_visibility` is required private metadata, either private or public. Private rejects recognized Google/Apple/Bing Maps and Waze destinations. Maps require an explicit public choice and the exact review/confirmation. Changing the private draft does not hide an already public link until confirmation. This is not a claim that every arbitrary external webpage is location-free: the service does not fetch or inspect destination content. No street address is inferred or edited.

Seller membership is rechecked inside the transaction. Reviews reuse T2's expiring digest-bound approval store with a distinct `confirm_business_links` action and the actor, business, both revisions, ordered links and visibility bound into the digest. Stale revisions, changed replay payloads and invalid/expired approvals return 409. False confirmation returns 400; buyer sessions return 403. A different seller cannot consume another shop's approval. Exact retries with the same key return the original result without writing again.

Confirmation updates links and increments business revision while preserving business status, identity, other profile fields and all product state. Business data, approval consumption, private audit, replay result and outbox event commit atomically. The candidate event is `business.profile_updated.v1` with only revision in data, not link values or private draft metadata. It is stored in the existing outbox; no new external consumer delivery is claimed. An unpublished business stays absent from public reads.

Migration 008 adds business_link_drafts, business_profile_audit and separate source_observation_links. Seller runtime needs its existing membership/business locks and business UPDATE, draft SELECT/INSERT/UPDATE, audit INSERT, approval consume, command_results and outbox privileges. Public readers retain only their existing projection grants. No direct browser database access is added.

The independent source overlays use `loadSourceLinks(pool)` or the operator CLI `source-observations.mjs load-links`. They appear as optional `evidence_links:{source_url,links,source_sha256}` alongside the original detail observation. Their hashes and storage are separate; the original source JSON and SHA remain unchanged. An overlay's source host must match the store or a parent/subdomain. There is no automatic route from these observed links to approved business links.

Verification uses real PostgreSQL and normal HTTP: private saves, scope, body identity rejection, invalid URLs/Linktree, stale review, explicit consent, order, replay, map visibility and injected outbox rollback. All code/data changes remain uncommitted until user review.
