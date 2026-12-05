# Seller catalogue approval candidate

Based on T1 catalogue commit `5a3001171c834234566fc853515bb3d2d6b98596` and imported contract seed `5b11bee9b98daf3e4bca51c00ccf60c35d397ff9`. T2 owns the approval service. T1 owns authentication, catalogue transactions and ordered migrations.

Construct `sellerConfirmation(pool, authenticatedContext)` for each request. T1 must supply a zero-argument resolver bound to the verified server session that returns its actorId and businessId or rejects. T1 must also mount the authenticated review and explicit human confirmation handlers with request-forgery protection appropriate to the session. The checkout supplies the catalogue membership check and no seller login or authenticated route. The tests inject fictional sessions.

The review handler calls `prepare({productId, action, expectedRevision, draftRevision})` to obtain T1's reviewed fields and challenge. On the seller's confirmation gesture, the confirm handler calls `confirm({productId, action, expectedRevision, draftRevision, approvalId, idempotencyKey, requestId})`. Keep confirmation out of model-callable tools. The adapter uses T1's digest over actor, business, action, product, product revision, draft revision and reviewed content digest. Both port methods write on T1's transaction client.

## Approval table migration

T1's [migration 002](../business/migrations/002_catalogue_approvals.sql) creates the private catalogue challenge table. Run the ordered business migrations for both local setup and tests. The seller HTTP integration test compares migration 002 with the [original T2 proposal](proposals/catalogue-approvals.sql) byte for byte. The adapter issues five-minute challenges. T1 and T2 still need to agree on expiry and retention before rollout.

## Run locally

From the repository root, install T1's locked dependencies and build the catalogue. Start a disposable PostgreSQL instance with a loopback port and a local role with database creation privileges. Each test creates and drops a uniquely named database.

```sh
npm --prefix packages/business ci
npm --prefix packages/business run build
docker run --rm -d --name wakilku-t2-test -p 127.0.0.1:55483:5432 \
  -e POSTGRES_DB=wakilku_t2 -e POSTGRES_HOST_AUTH_METHOD=trust \
  postgres:17@sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9
until docker exec wakilku-t2-test pg_isready -h 127.0.0.1 -U postgres; do sleep 1; done
DATABASE_URL=postgresql://postgres@127.0.0.1:55483/wakilku_t2 \
  node --test packages/business/test/*.test.mjs packages/seller-approval/test/*.test.mjs
docker stop wakilku-t2-test
```

On 2026-12-05, PostgreSQL 17.12 and Node 20.18.1 passed all four adapter integration tests and all six T1 catalogue tests. The adapter tests exercise publish and withdraw, forged identity claims, buyer and cross-shop denials, same-shop seller substitution, expired and stale approvals, every binding field, concurrent consumption and rollback after an outbox error. The buyer plugin's six offline tests passed separately. The contract validator passed its seed and reference checks. All provider integrations were unrun.
