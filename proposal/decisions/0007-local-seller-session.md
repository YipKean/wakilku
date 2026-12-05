# Local seller session and approval integration

Date: 2026-12-05. Base: main 31859c9. T1 owns routes, session storage and ordered migrations. T2 owns approval behavior; T3 owns the MCP transport and buyer tools.

Allocate T2's exact proposed catalogue_approvals SQL as migration 002. Add migration 003 for an explicitly local fictional session store. Preserve migration 001 and its checksum. Do not adopt an unknown pre-existing table automatically. The migration runner defaults to the latest version and supports a target for upgrade testing.

An operator provisions a random one-hour bearer token for one seeded persona. PostgreSQL stores its hash, actor, business, expiry and revocation. The HTTP request supplies no identity or shop scope; the server resolves the token and reloads membership. This satisfies the seed's bearerAuth shape for a local demo without claiming a production issuer or identity provider.

Mount T2 sellerConfirmation behind POST product review, publish and unpublish routes. The request-bound resolver closes over verified session context. Use snake_case HTTP fields and server request IDs. Reject extra fields, foreign browser origins and cross-site requests. Explicit bearer headers avoid ambient-cookie authentication. T2's five-minute approval lifetime is accepted only for this local demonstration; expiry and retention still need owner approval for rollout.

Publication, approval consumption, audit, outbox and replay outcome stay in T1's transaction. The real T3 PostgreSQL MCP mode reads each result through a view-only login. No T2 or T3 implementation files change.

Affected candidate interfaces are C1/C2 authenticated confirmation and C8 current catalogue reads. Tests cover clean/001 upgrade, server sessions, membership, exact revisions, replay, rollback and MCP withdrawal. T2 must remove its test-only duplicate CREATE TABLE now that migration 002 owns the table. The shared contract freeze and production authentication remain unapproved.
