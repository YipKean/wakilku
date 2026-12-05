# T3.1 buyer visibility and replay

5 December 2026, on base `06a89ea` against catalogue v1 baseline `21dba87`. Node 26.13.1, PostgreSQL 17.12 and the PostgreSQL driver served real MCP requests over loopback. Data came from the fictional two-shop seed. The buyer database login could select only the two public views. The buyer integration uses a test approval adapter. The separate seller HTTP suite exercises T2's database-backed approval service with local seller sessions.

| Check | Observed through T3 |
|---|---|
| Publication | Search hid the private draft. After confirmation, the same product ID returned 2800 MYR sen per box of 10. |
| Shop isolation | A public product in a second shop stayed inaccessible through search, detail and contact. The other shop profile also stayed hidden. Injected private marker fields did not reach the buyer response. |
| Private edits | Saving a RM30 draft left the public product at RM28. A one-pack budget check still returned 2800 sen. |
| Withdrawal and replay | On the next read, search returned no product. Details, budget and contact reported unavailable for the previously known ID. This remained true after repeated withdrawal and delayed publication confirmations with their original idempotency keys. |

The database recorded one publication envelope at revision 2 and one withdrawal at revision 3, with the original confirmation request IDs. Each command retry returned its historical acknowledgement. The test passed the real publication envelope into T3’s discovery handler while the listing was public. It returned a candidate at 2800 sen from T1’s catalogue, using a database role with access to the public views. After withdrawal, the same handler received the committed envelopes in withdrawal → publication → duplicate publication order. All three returned a removal for the same product. All four MCP buyer lookups stayed hidden. The test drives delivery directly; wiring T1’s dispatcher and retry worker remains open.

## T1 dispatcher handoff

Import `discoveryEventHandler` from [the T3 discovery consumer](../../discovery/catalogue-events.mjs). Bind it once per configured shop with `const receive = discoveryEventHandler(authorizedBusinessId, catalogue)`, where `catalogue` supplies T1’s `readPublished(businessId)`. Call `await receive(row.event)` for each committed outbox record. The configured shop scope must come from trusted configuration.

Current T1 publications and withdrawals carry `business_id`, `data.product_id` and `data.revision`. The event identifies which listing to reread; only the current public record determines its visibility and price. A visible product returns `{ action: "candidate", listing }`. A hidden product returns `{ action: "remove", business_id, product_id }`. A different shop, producer, schema version or unsupported event type returns `{ action: "ignore" }` without reading the catalogue. Invalid product payloads and catalogue read failures reject so the dispatcher can report or retry the delivery.

The handler keeps no second catalogue. Its result describes the instant of its read. Keep buyer-facing search and contact on current canonical reads even if event deliveries overlap. T1 currently emits no business visibility or product-update envelope with a reviewed payload; those need an agreed producer contract before registration.

## Repeat

Install the locked dependencies under `primitives/link-import`, `packages/business` and `packages/buyer-agent`. Set `DATABASE_URL` to a dedicated local PostgreSQL administrator connection with a `wakilku_` database name. The seller HTTP suite expects passwordless, loopback-only test roles as in the business package's test compose file. The tests create and remove their own databases and roles.

| Command from the repository root | Result |
|---|---|
| `npm run build --prefix packages/business` | Passed |
| `node --test packages/discovery/catalogue-events.test.mjs` | 2 passed, including scope and retry behaviour |
| `node --test packages/buyer-agent/integration/postgres.mjs` | 1 passed, including the bound discovery consumer and four buyer lookups |
| `npm run test:integration --prefix packages/business` | 6 passed |
| `npm test --prefix packages/buyer-agent` | 13 passed |
| `node --test packages/buyer-agent/integration/public-http.mjs` | 3 passed for T1’s public endpoint, scoped snapshots and replacement of a seller-approved file |
| `node --test proposal/contracts/catalogue-v1/compat.test.mjs` | 2 passed |
| `uv run --with 'jsonschema[format]' python agamennon-codex/scripts/validate_contracts.py` | Seed examples and references passed |

The buyer integration also passed independently using a password-authenticated local database. Human owner approval remains in the catalogue decision record.
