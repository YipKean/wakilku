# Instructions for Codex and implementation agents

## Scope and authority
- This repository begins as a product/architecture specification. Do not represent it as a running application or assume any existing cloud accounts, keys, APIs or approvals.
- Read README, common agreement, contract guide, acceptance tests and decision register before editing code. User/team-approved changes override these proposed defaults; record deviations in an ADR.
- Preserve the three ownership domains. T1 owns identity/catalogue/integration infrastructure; T2 owns seller/marketing and the shared Live gateway; T3 owns buyer/discovery/leads. Shared contracts require review by affected owners; breaking changes require all three.
- No traditional seller dashboard. Use chat, voice, camera, compact action cards and review/confirmation UI. Minimal account/permissions settings are allowed.
- Native PWA must work independently of ChatGPT/Dots. MCP is an adapter, not the core application or a means of obtaining camera access.

## Engineering rules
- TypeScript, pnpm workspace, modular monolith, PostgreSQL, API-first. Separate persistent Live gateway and job worker only where runtime needs justify it. Pin dependency/model versions after validating official documentation. Do not invent provider capabilities.
- Keep `contracts/` authoritative for initial shared schemas. Generate or synchronize typed validators from the canonical contracts. Do not silently change IDs, state names or field semantics. If contracts change, update fixtures and tests.
- One authoritative business/product store; no direct cross-domain table writes. Derive tenant, actor and role from validated server auth, never AI-supplied arguments. No model-to-database or unrestricted tool access.
- All writes are schema validated; retriable operations require idempotency. Use optimistic revisions and transactionally recorded outbox events. Consumers must deduplicate and handle out-of-order versions. Do not mark a product searchable before it is published.
- AI prepares drafts; explicitly confirmed product publication, external publishing, campaign approval and lead sharing require server-enforced authorization. Bind approval to exact revision, channels and schedule. Changes invalidate approval. Never treat model-generated text as an approval token. Reconcile ambiguous external publishes before retrying.
- Keep credentials server-side and encrypted as appropriate. No secrets, real customer data or provider access tokens in fixtures, prompts or logs. Use mock adapters until credentials and permissions are explicitly configured.
- Provide text fallback. Live mode uses opt-in microphone/camera, visible recording/session status, interruption cancellation, disconnect handling and no raw media retention by default. Verify selected provider format and quotas. Never promise perfect Malaysian code-switching.
- Return only published public catalogue data to buyer/MCP public search. Verify current product status/price before recommendation and handoff. Do not fabricate inventory, availability, engagement, sales or lead outcomes.
- Prioritize tests: tenant isolation, authorization, duplicate/out-of-order events, approval invalidation, price accuracy, audio interruption, search visibility, social fallback and referral attribution.

## First task
Implement only the first milestones in CODEX_START.md. Inspect existing files before scaffolding. Provide a plan and record assumptions; run tests, list changed files and actual results. If external dependencies or approvals are unavailable, use clearly labelled mocks and explain what remains. Never claim real provider integration from a stub.
