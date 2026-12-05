# Common technical development agreement — proposed v0.1

## Product agreement
One shared commerce ecosystem, mobile-first PWA, no traditional seller portal. Sellers connect existing channels and manage via natural language. Buyers discover public products via chat/voice/visual interactions. Native Live experience is independent of external AI hosts.

## Contract agreement
- `contracts/` is canonical initial interchange contract; update fixtures and tests for changes. Shared JSON uses snake_case; IDs UUID (v7 preferred), timestamps ISO 8601 UTC, display timezone Asia/Kuala_Lumpur, MYR ISO currency, integer minor units (RM28 = 2800 sen), BCP 47 locales.
- REST is versioned `/v1`, JSON, standard response/error envelopes; schema-validation and server-authorized tenant context. Idempotency-Key for retriable writes, X-Request-ID for tracing. Revision/If-Match or explicit expected_revision for optimistic updates; 409 on conflicts.
- Live gateway shared and role-configured. WebSocket protocol versioned independently; use same tool executor for text, live and external MCP. No AI direct database access. Explicit permission to use media; text fallback.
- Domain events versioned with `event_id`, `event_type`, `schema_version`, `source`, `occurred_at`, `business_id`, `correlation_id`, `data`. Transactional outbox, at-least-once delivery, idempotent consumers, stale revision protection. Never promise exactly-once provider actions.
- One authoritative catalogue, one auth system, domain-only writes. No raw tokens in model context. Public data is explicitly published only.

## Development agreement
Use one Git monorepo; protected main, feature branches `feat/t1-*`, `feat/t2-*`, `feat/t3-*`; fixes `fix/tN-*`. PR review and CODEOWNERS, build/lint/typecheck/tests, shared fixtures, coordinated migrations. Shared contract edits require affected owners; breaking changes all three. Record decisions as ADRs. No direct production edits. Use local/staging/production separation and `.env.example` placeholders. Do not commit credentials. Owner 1 coordinates CI/CD; each owner supplies tests.

## Security and autonomy agreement
L0 read, L1 prepare draft, L2 execute with explicit authorization and confirmation, L3 bounded standing consent (future). Product publication and campaign approval must be bound to exact revision. Approvals are server-issued/verifiable and actor/tenant scoped, not inferred from model output. Changes invalidate prior approval. Private data, raw media and lead identity protected by consent/retention; apply legal review before production. See security spec.

## Definition of done
A seller can onboard, receive a public profile, add a product through live voice/camera, review and publish, trigger a marketing draft and approve/export or publish, then a buyer can discover that product through voice and contact seller. Verify cross-tenant isolation, event reliability, visibility, pricing and approvals. Full demo includes buyer camera search; if unavailable, label the fallback and unmet criterion. No traditional seller portal. Tests must actually run and pass; provider mocks clearly marked.

## Approval (not yet signed)
Owner 1: ____________________ Date: __________

Owner 2: ____________________ Date: __________

Owner 3: ____________________ Date: __________
