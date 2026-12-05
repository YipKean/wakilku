# PostgreSQL execution evidence

Executed locally on 2026-12-05. PostgreSQL 17.12 in Docker, image digest sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9. Real database operations; mock authenticated identity and test approval adapter. No external accounts or providers.

## Checks

- npm ci with the committed lockfile succeeded.
- npm run typecheck passed.
- npm test passed all six integration tests against fresh PostgreSQL databases.
- npm audit reported zero known dependency vulnerabilities at execution time.
- The repository seed-contract validator passed via uv run --with jsonschema python agamennon-codex/scripts/validate_contracts.py. This is separate from the application tests.
- Docker Compose configuration and startup health checks passed.
- Migration and seed reruns preserved records. Migration checksum verification passed.

One earlier test teardown used DROP DATABASE WITH (FORCE), which could terminate a closing pool connection and emit an uncaught error. Cleanup now closes the pool and uses normal DROP DATABASE. The corrected suite passed. No production guard was weakened.

## Restart and current-read proof

The following commands ran against a fresh Compose volume:

```sh
docker compose -p wakilku-catalogue -f packages/business/compose.yaml up -d --wait
export DATABASE_URL=postgres://postgres@127.0.0.1:55439/wakilku_t1
npm --prefix packages/business ci --ignore-scripts
npm --prefix packages/business run migrate
npm --prefix packages/business run seed
node packages/business/demo.mjs publish
docker compose -p wakilku-catalogue -f packages/business/compose.yaml restart catalogue-db
node packages/business/demo.mjs verify-published
node packages/business/demo.mjs replay
node packages/business/demo.mjs private-update
node packages/business/demo.mjs withdraw
```

Observed records:

| Step | Public price | Pack | Outbox rows |
| --- | --- | --- | --- |
| Publish | 2800 MYR sen | box/10 | 1 |
| PostgreSQL restart and new process | 2800 MYR sen | box/10 | 1 |
| Replay | 2800 MYR sen | box/10 | 1 |
| Private draft changed to 3000 | 2800 MYR sen | box/10 | 1 |
| Withdraw | No public product | Not exposed | 2 |

Canonical ID stayed 00000000-0000-4000-8000-000000000002. The private draft retained 3000; the withdrawn canonical record retained its approved 2800. Final audit rows were 2. A separate earlier container restart exercise produced the same behavior. The verification containers were stopped afterward; their fictional data was retained.

## Negative and concurrency evidence

The integration suite checks buyer and cross-shop denials; stale draft/product revisions; altered, expired and reused confirmations; changed idempotency payloads; concurrent identical requests; invalid money and pack quantity; unowned media; private-field exclusion; business and product withdrawal; unchanged approved price after a private edit; and compatibility with T3's existing search/detail functions.

Injecting an outbox CHECK constraint failure after approval consumption rolled back the product mutation, approval consumption, audit and retry row. Removing the injected constraint allowed the same command to complete once.

## Remaining boundaries

This is not an M0 freeze or a full H02/M1 pass. T2 must supply the production approval adapter and authentication integration; T3 must wire current reads into its transport. Event dispatch, consumer replay, browser UI, source imports, rejection-audit retention and production access controls remain open. No live dot or Telegram call was made. The imported contract source remains proposed, not signed off.
