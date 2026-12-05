# Contract-first implementation plan

Four-week schedule is illustrative; no delivery commitment. Prefer a working vertical slice over broad mock UI.

| Milestone | T1 | T2 | T3 | Exit |
|---|---|---|---|---|
| M0 / week 1 | Schema, auth boundaries, contract fixtures, repo/CI | Tool registry, shared Live interface/mock | Search mock + contract tests | All owners agree contracts; tests run |
| M1 / week 1–2 | Persist business/profile/catalogue + outbox | Seller text chat creates draft via tool | Search published fixture/data | Text vertical slice works |
| M2 / week 2 | Profile/links and approval plumbing | Shared realtime voice/camera + confirm product | Buyer voice search | Native live session works with mock then real provider if configured |
| M3 / week 3 | Authorized connector interface | Campaign draft/event consumer, review/export | Search indexing, filters, visual matching | Product event fanout works; privacy tests |
| M4 / week 4 | Eligible social integration, optional MCP | Scheduling, publish/retry, lead notifications | Contact handoff, consent, referral tracking | Shared end-to-end demo, fallback clearly labelled |

Dependencies: T1 contracts unblock all; T2 Live interface mock unblocks T1/T3; T3 canonical catalogue verification depends on T1; T2 marketing fanout depends on T1 published event; real social publishing depends on provider approval, not calendar. Integrate at each milestone. Defer P1/P2 until core exit tests pass.

## First coding session
1. Inspect repo and dependencies. Initialize pnpm workspace only if absent; document decisions; do not overwrite specs.
2. Generate shared typed validators and OpenAPI client; contract fixture tests. Establish Git CI and test DB.
3. Implement auth context, business/product storage, lifecycle, outbox + per-consumer delivery.
4. Stub seller and buyer text paths and fake campaign generator/indexer. Demonstrate a product saved, published, indexed and contacted.
5. Add Live adapter mock and UI; then integrate selected actual provider only with verified docs/credentials. Validate media and cancellation.
6. Add provider/social adapter mocks, approval and export. Real integrations require explicit configuration and separate staging tests.
