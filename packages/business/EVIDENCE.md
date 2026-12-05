# PostgreSQL execution evidence

## Profile links and real-store link evidence (uncommitted candidate)

5 December 2026: the scoped seller profile link read/draft/review/confirm flow passed normal HTTP against fresh PostgreSQL, including private-save isolation, ordered links, stale revisions, body identity injection, buyer/other-shop denial, explicit consent, Linktree and unsafe URL rejection, map privacy, exact replay and outbox failure rollback. Business-only audit/event writes leave product records unchanged. Existing catalogue v1 projections are reused.

Loaded PM's food-links and retail-links into the dedicated storefront DB at 127.0.0.1:59752/wakilku_storefront: 21 overlay rows and 76 links. Repeat load returned the same rows. Exact before/after comparisons verified the original 21 observations and SHA values, and every canonical business row, were unchanged. Links are separate private evidence, never seller-approved data. See BUSINESS-LINKS.md for the agreed endpoint shapes and limitations.

## Private directory: 21 real stores (uncommitted candidate)

5 December 2026: loaded PM's food-stores (10 stores/10 products), retail-stores (10/20), and existing Lavaa (1/4) into the running dedicated storefront database at 127.0.0.1:59752/wakilku_storefront. Repeating the load preserved 21 rows, 21 distinct storefront URLs and 34 products. Normal HTTP directory read and all 21 scoped detail reads passed. A single-Lavaa token listed one store, denied ANAABU detail with 401, and missing credentials returned 401. Temporary verification credentials were deleted; existing sessions and catalogue state were preserved.

The isolated real-PostgreSQL HTTP suite passed all 7 tests, including batch rollback on conflicting source, idempotent repeat, null fields, unsafe URLs, duplicate storefronts, scope and revocation. Existing tests continue to cover Lavaa isolation and actual buyer MCP visibility. Candidate changes are limited to T1 backend/migration/docs/tests; no commit or push is authorized yet. Source files are owned by PM. SOURCE-OBSERVATIONS.md records endpoint shapes, provisioning, and runtime grants.

## Firebase Google identity backend

5 December 2026: actual Firebase Auth Emulator 15.38.1 on 127.0.0.1:9199, project demo-wakilku, Node 24.13.1 and the isolated local PostgreSQL container. The dedicated Firebase test passed with real emulator-issued Google tokens, Admin SDK verification and normal seller HTTP reads. It covers mapping allow/deny/conflict, non-Google denial, wrong-shop access, session logout/expiry, deleted mapping, disabled user, Firebase revocation, issuer and project mismatch. No live Firebase project or Google account was used. Seller engineering owns the provider chooser and its single seeded Ah Bakes Seller identity on port 9099.

After migration 006, all 6 HTTP integration tests, 8 catalogue/DTO tests, 2 pinned catalogue-v1 compatibility tests, typecheck and the root contract validator passed. Dedicated test command: FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9199 DATABASE_URL=postgres://postgres@127.0.0.1:55439/wakilku_t1 node --test packages/business/firebase-test/auth.test.mjs, using Node24 PATH. Full setup and exported APIs are in FIREBASE-AUTH.md. Existing fixture/public wire contracts remain unchanged; Lavaa access remains a separate observation grant.

## Lavaa private source observations

5 December 2026: source dataset supplied by PM at commit 1d3529c, loaded without live calls into separate migration-005 tables. Node 24.13.1 on the isolated wakilku-catalogue-read-routes PostgreSQL container: 6 HTTP integration tests, 8 catalogue/DTO tests, 2 pinned catalogue-v1 compatibility tests, typecheck and root seed/reference validation passed. Commands use the same DATABASE_URL and Node path recorded below.

The normal GET /v1/source-observations/lavaa response matches every input source row, including Ladoo at 120 sen / 1 PCS, unresolved 1 QTY units and Almond London variant prices. A new server/database pool reads the same persisted observation. Tests reject missing, seller, wrong-dataset, expired and revoked observation credentials; observation credentials cannot read seller drafts. Loading creates no catalogue identities or approvals, does not modify seeded products, and never exposes Lavaa through public views. The buyer database role cannot read either new private table. Repeat identical load is idempotent; changed source conflicts. No live seller authentication or seller confirmation is claimed.

The separately requested synthetic label correction also passed: fresh Ah Bakes uses Home bakery; exact prior cleanup at revision 2 advances to 3 with old JSON saved privately. Merchant-edited profiles remain skipped. No presenter state was reset. Frontend integration and UX evidence remain with Seller engineering; see SOURCE-OBSERVATIONS.md for operator exports and commands.

## Explicit sample import and rehearsal profile

5 December 2026: PM approved the separately labelled Ah Bakes sample import. With Node 24.13.1 and the isolated wakilku-catalogue-read-routes PostgreSQL container, all 5 HTTP integration tests and 8 catalogue/DTO tests passed. Typecheck, 2 pinned catalogue-v1 compatibility tests and the root seed/reference validator passed. Initial integration execution with default Node 20 failed because the current buyer package imports node:sqlite; rerunning with installed Node 24 passed. Use Node 24 for release checks.

New checks exercise the actual extractor through HTTP, saved evidence and private revision, invalid sources/body identity, buyer/other-shop rejection, stale retry, source-write rollback, retained pack, unchanged published projection after reimport, clean/upgrade migration 004, fresh clean business labels, exact-original profile cleanup/history and merchant-edit preservation. The route performs no network fetch. No frontend or presenter database was changed. The independent UX audit and browser-to-server integration remain with Seller engineering.

Commands: PATH=/Users/tyh/.nvm/versions/node/v24.13.1/bin:$PATH DATABASE_URL=postgres://postgres@127.0.0.1:55439/wakilku_t1 npm --prefix packages/business run test:integration; same environment with npm --prefix packages/business test; npm --prefix packages/business run typecheck; node --test proposal/contracts/catalogue-v1/compat.test.mjs; uv run --with jsonschema python agamennon-codex/scripts/validate_contracts.py.

## Seeded storefront routes

On 2026-12-05, T1 and Seller engineering agreed an authenticated seller product/draft GET, authenticated draft PUT and public catalogue GET. Typecheck, all 8 catalogue/DTO tests and all 3 HTTP integration tests passed against the separate wakilku-catalogue-read-routes PostgreSQL container. The new HTTP test reads both revisions, rejects buyer/other-shop access and invalid edits, saves privately, reloads, publishes, preserves RM28 after a private RM30 edit, then verifies product and business withdrawal through public GET. The existing integration continues to verify the real T3 MCP path. No frontend code or presenter database was changed.

Commands: npm --prefix packages/business run typecheck; DATABASE_URL=postgres://postgres@127.0.0.1:55439/wakilku_t1 npm --prefix packages/business test; the same DATABASE_URL with npm --prefix packages/business run test:integration. Import remains outside this agreed seeded-listing frontend slice.

## Seller session integration at base 31859c9

Executed 2026-12-05 on local PostgreSQL 17.12. New migration 002 matches T2's proposal byte-for-byte; migration 003 stores fictional session hashes. Clean installation and upgrade from tracked 001 preserved the seed and passed checksum checks.

Commands executed with DATABASE_URL=postgres://postgres@127.0.0.1:55439/wakilku_t1:

- npm --prefix packages/business run test:integration: 2 tests passed, including the full HTTP-to-MCP workflow and clean/upgrade checks.
- npm --prefix packages/business test: 6 catalogue tests passed.
- node --test packages/buyer-agent/integration/postgres.mjs: 1 existing T3 PostgreSQL MCP test passed.
- npm --prefix packages/business run typecheck: passed.
- uv run --with jsonschema python agamennon-codex/scripts/validate_contracts.py: seed/reference checks passed.
- Real CLI session provisioning produced a mode-0600 curl config. The running seller server reviewed and published the canonical product at 2800 MYR sen, box/10, revision 2.

The new workflow uses actual T2 sellerConfirmation/catalogueApprovals and T3's actual PostgreSQL MCP mode with a view-only database login. It checks absent/forged/expired/revoked sessions, live membership changes, buyer/other-shop denial, rejected body identity, browser origin checks, explicit confirmation, expired/stale approvals, concurrent retries, changed replay, injected outbox rollback, private RM30 isolation and withdrawal. It initializes MCP and invokes tools over local HTTP. No external dot account or provider is involved.

Known owner follow-up: all 4 T2 standalone tests fail during setup with PostgreSQL 42P07 because they run their proposed CREATE TABLE after migrate() now installs migration 002. T2 must remove the redundant table-creation call and unused readFile import. No T2 files were modified. This is not an all-suites-green claim; the new integration suite exercises the real T2 port successfully.

No production identity or shared-contract freeze is claimed. The one-hour opaque session and T2's five-minute approval are local-demo policies. Production identity, session policy and approval retention require human owner agreement. See SELLER-HTTP.md for the reproducible runbook. Original slice evidence follows.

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
