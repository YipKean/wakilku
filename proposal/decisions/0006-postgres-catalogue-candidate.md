# PostgreSQL catalogue candidate

Date: 2026-12-05. T1 owner: Yi Hong. Base: main 49b8e7e.

Imported source 5b11bee9b98daf3e4bca51c00ccf60c35d397ff9 is a seed, not a reviewed freeze. Its decision register remains proposed. Preserve its canonical UUIDs, JSON shapes, integer MYR amounts, pack units, availability and event envelope. This work approves no shared schema change.

Keep the first persistent slice in packages/business. Store canonical products separately from private drafts. Confirmation binds actor, business, action, product, both revisions and exact content. Consume approval, write product, successful audit, retry result and outbox event in one PostgreSQL transaction.

T2 owns production approval. The injected ApprovalPort uses the same transaction client. The test adapter owns only test_approvals, which application migrations do not create. This demonstrates durable expiry and consumption without settling T2's schema. Real authentication and T2's reviewed adapter remain dependencies.

T3 can consume Catalogue.readPublished(businessId). Its businesses/products result matches the existing buyer adapter. Current PostgreSQL reads filter both visibility states and allowlist public fields. The dot presentation decision remains unchanged. A one-time JSON export cannot guarantee current withdrawal visibility.

Candidate interfaces affect C1/C2 seller draft/confirmation, C3 publication and withdrawal payloads, and C8 public reads. T1/T2 review approval and transaction semantics. All three owners review public projection and events before a freeze. No other lane code is changed.

Acceptance uses fresh disposable PostgreSQL databases for RM28 box/10, private RM30 isolation, membership, tenant denial, revisions, expiry, concurrent retries, changed payloads, rollback, owned assets and public privacy. A container restart verifies durability. See packages/business/README.md and EVIDENCE.md for commands and boundaries.
