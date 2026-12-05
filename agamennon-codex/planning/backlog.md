# Initial backlog

| ID | Owner | Priority | Task | Dependency |
|---|---|---|---|---|
| SH-01 | All | P0 | Approve contracts, states, decisions; pin stack | — |
| T1-01 | T1 | P0 | Repo/CI, DB migration and auth context | SH-01 |
| T1-02 | T1 | P0 | Business onboarding/links/public page | T1-01 |
| T1-03 | T1 | P0 | Product CRUD, asset upload, review/publish | T1-01 |
| T1-04 | T1 | P0 | Transactional outbox and consumer delivery | T1-03 |
| T1-05 | T1 | P0 | Manual safe links, connection capability interface | T1-02 |
| T1-06 | T1 | P1 | Real OAuth + Meta connector, webhook validation | T1-05, app eligibility |
| T1-07 | T1 | P1 | MCP remote auth, tool adapter | T2-01, T3-02 |
| T2-01 | T2 | P0 | Shared tool executor and approval | SH-01 |
| T2-02 | T2 | P0 | Seller text experience + product tools | T2-01, T1-03 |
| T2-03 | T2 | P0 | Shared Live session mock, voice, interruptions | T2-01 |
| T2-04 | T2 | P0 | Real provider adapter, camera product extraction | T2-03, verified credentials |
| T2-05 | T2 | P0 | Product event → campaign draft, captions/images/script | T1-04 |
| T2-06 | T2 | P0 | Campaign review, approval, manual export | T2-05 |
| T2-07 | T2 | P1 | Schedule/publish/analytics, reconcile failures | T1-06, T2-06 |
| T2-08 | T2 | P1 | Proactive reminders and lead notifications | T3-04 |
| T3-01 | T3 | P0 | Search index and stale/unpublished invalidation | T1-04 |
| T3-02 | T3 | P0 | Buyer chat, filters, grounded cards and compare | T3-01 |
| T3-03 | T3 | P0 | Buyer voice via shared Live gateway | T2-03, T3-02 |
| T3-04 | T3 | P0 | Safe handoff, referral/consent-aware lead | T3-02 |
| T3-05 | T3 | P1 | Still image / live visual matching | T3-01, T2-04 |
| SH-02 | All | P0 | E2E, tenant isolation, retry, state and consent tests | M1–M4 |
| SH-03 | All | P1 | Staging demo and provider-specific testing | configured providers |
