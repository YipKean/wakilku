# 0008 · Catalogue API v1 compatibility baseline

5 December 2026. The frontend and backend will preserve the catalogue v1 wire format at commit 21dba87fa63671abc2f388f6ea258d27881dfa7b. Yi Hong approved this baseline for T1 at 12:10 MYT on 5 December. On the same date, zhi Heng approved T3 buyer visibility on condition that all four PostgreSQL checks passed. The checks passed for shop isolation, published-only discovery, private draft prices and removal on the next read after withdrawal. [PostgreSQL and buyer MCP evidence](../../packages/buyer-agent/integration/withdrawal-replay.md)

On 5 December 2026, Kean approved T2’s confirmation and retry rules at `21dba87`. The seller confirms the exact product and draft revisions reviewed. Retrying the same confirmation with the same key returns the original result without applying the change again. All three owners have now ratified the catalogue v1 baseline.

| Interface | Existing v1 operation |
| --- | --- |
| Seller product and private draft | GET /v1/seller/products/{id} |
| Save private fields | PUT /v1/seller/products/{id}/draft |
| Review exact terms | POST /v1/products/{id}/review |
| Confirm publication or withdrawal | POST /v1/products/{id}/publish or /unpublish with Idempotency-Key |
| Buyer catalogue | GET /v1/public/businesses/{id}/catalogue |

The [DTOs](../../packages/business/dto.ts) define names and scalar types. The [HTTP guide](../../packages/business/SELLER-HTTP.md) describes the envelopes and errors. Preserve canonical UUIDs, integer MYR sen, unit and pack quantity, explicit availability and exact revisions. A private edit cannot change a public price. Withdrawal removes the product from the next public read. Actor identity and role come from trusted context.

T1 (Yi Hong) owns storage and the public projection. T2 (Kean) reviews seller confirmation and replay semantics. T3 (zhi Heng) reviews buyer scope and visibility. Record each human sign-off against the baseline SHA before marking the shared contract ratified. A breaking field, meaning, authority or visibility change requires a versioned replacement, migration plan, compatibility tests and affected-owner review. Private storage can evolve behind these routes. Import evidence, fulfilment extensions, checkout and payment remain separate decisions.

From the repository root run the business build and then
`node --test proposal/contracts/catalogue-v1/compat.test.mjs`.
Keep these consumer fixtures independent of changes to the upstream seed. Also run the real seller HTTP → PostgreSQL → buyer MCP tests under packages/business/integration and packages/buyer-agent/integration with a disposable database before shipping changes to the boundary.
