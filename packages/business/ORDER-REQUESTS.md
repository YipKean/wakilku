# Public shops and buyer order requests

T1 candidate backend, additive to catalogue v1. Inspected `origin/main` at `89fac45`: buyer contact creates an enquiry, and seller inbox marks enquiries handled. There is no checkout/order emitter to reuse. These new records are actual buyer-submitted **order requests**, with status `requested`; they do not establish seller acceptance, stock reservation, payment, delivery or a completed sale. Existing enquiries remain separate.

## HTTP contract

Existing envelope `{success:true,data,meta:{request_id}}`, origin protection and no-store policy apply.

| Route | Authorization / result |
|---|---|
| `GET /v1/public/businesses` | Public `{businesses:[Business]}` from `published_businesses` only, ordered by name/ID. Never private source observations. |
| `GET /v1/public/businesses/{business_id}/catalogue` | Existing public projection, scoped to published shop and products. |
| `GET /v1/seller/order-requests` | Verified seller's shop only: `{order_requests:[OrderRequest]}`. Empty list is valid. |
| `GET /v1/seller/order-requests/{id}` | Verified seller's shop only: `OrderRequest`; other shop404. |
| `POST /v1/buyer/businesses/{business_id}/order-requests` | Verified shop-scoped buyer, exact body below, `Idempotency-Key`. Returns `OrderRequest`. |
| `GET /v1/buyer/order-requests/{id}` | Same buyer and shop only; another guest404. |

POST body:

```json
{"product_id":"00000000-0000-4000-8000-000000000003","expected_revision":2,"quantity":2,"confirmed":true,"contact":{"name":"Test Buyer","destination":"buyer@example.test"}}
```

Use the actual product ID/revision returned by the public catalogue; the illustrative ID above is not a guaranteed current listing. Prices/totals, buyer identity and arbitrary fields are rejected in input. Quantity must be a positive safe integer. Current shop/product must be published; an explicitly out-of-stock product is unavailable. Unknown availability permits only a request for seller handling, never a stock promise. Changed product revision returns409. The code snapshots the current published terms and calculates integer-sen total, rejecting overflow.

OrderRequest has exactly these keys:

```
{id,business_id,product_id,product_revision,status:'requested',quantity,
 unit_price_minor,total_minor,currency:'MYR',product_name,unit,
 quantity_per_unit,created_at}
```

Buyer ID stays in storage, not the seller/public DTO. There is no payment field. Identical retries by the same buyer/shop/key return the original receipt even if the product was subsequently withdrawn; a changed body with that key returns409. Different buyers may use the same key independently. Requests/audit/outbox commit atomically; event `order.requested.v1` contains only request and product IDs, no buyer identity. No external event delivery is implemented here.

## Guest browser session (server-only)

Import `packages/business/buyer-session.mjs`:

```js
const token = await provisionGuestBuyerSession(pool, businessId)
const context = await resolveBuyerSession(pool, `Bearer ${token}`)
await revokeGuestBuyerSession(pool, token)
```

Provision only on an explicit shopper Continue/Request-opening action. It requires an existing published shop, allocates a random unique actor and buyer-only membership, and returns a random256-bit token. Only the hash is stored; expires in one hour. No personal data, account signup or seller grant is created. The BFF owns a separate per-shop HTTP-only/SameSite cookie; keep its lifetime at most one hour, do not expose the token to JS or logs. Before reuse, resolve the cookie token and compare `context.businessId`; do not silently mint a fresh identity during order submission. Invalid/expired/revoked sessions require explicit continuation again. Revocation is idempotent and cannot revoke seller/Firebase sessions. Two guest actors in one shop cannot read one another's receipts. Identity continuity after cookie expiry is outside this slice.

## Migration and proof

`011_order_requests.sql` depends on001 only. The candidate checkout retains its already-applied009 onboarding/010 live-source numbering. Ops reserves release009 photos/010 onboarding/011 requests/012 imports and owns filename-version manifest integration. **Do not renumber or rewrite the legacy applied checksums.** Migration011 applied to dedicated onboarding DB57351 with existing business JSON unchanged; zero fake requests inserted. No reseed or real-source publication.

From the seller checkout with Node24 and local disposable PostgreSQL55439:

```sh
npm --prefix packages/business run build
DATABASE_URL=postgres://postgres@127.0.0.1:55439/wakilku_t1 node --test packages/business/integration/order-requests.mjs
```

This executable proof creates a fresh database, upgrades10→11, provisions two distinct guests, publishes only the fictional fixture through seller review/confirm, creates requests through authenticated HTTP, and observes them through the owning seller dashboard. It verifies empty lists, RM28 ×2 =5600sen, box/10, seller/buyer role denial, cross-shop and cross-guest privacy, invalid/overflow/tampered input, stale revision, concurrent replay, outbox rollback, reconnection, withdrawal, session revocation/expiry and directory visibility. The disposable database is removed afterward. Real scraped merchants are never published by this proof.

UI/BFF and consumer verification belong to PM/buyer engineering. No payment provider, checkout reservation, acceptance/status-update UI or customer messaging is added. No commit or push by T1.

New requests require a buyer name and a phone number or email. Only the owning seller and guest can read contact details on the individual receipt. The list, audit and outbox omit them. Older receipts remain readable.
