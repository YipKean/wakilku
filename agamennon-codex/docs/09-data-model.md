# Data model and domain ownership

UUID primary keys (v7 preferred), UTC timestamps, MYR integer minor units, optimistic revisions, FK constraints, indexed tenant scope. Human-readable slug unique globally. JSON schema contracts describe interchange, not SQL migrations. Use database constraints in addition to application validation. No other domain writes a domain's tables directly.

```mermaid
erDiagram
 USERS ||--o{ BUSINESS_MEMBERS : joins
 BUSINESSES ||--o{ BUSINESS_MEMBERS : grants
 BUSINESSES ||--o{ BUSINESS_LINKS : displays
 BUSINESSES ||--o{ SOCIAL_CONNECTIONS : authorizes
 BUSINESSES ||--o{ PRODUCTS : owns
 BUSINESSES ||--o{ ASSETS : owns
 PRODUCTS ||--o{ PRODUCT_ASSETS : references
 ASSETS ||--o{ PRODUCT_ASSETS : attached
 PRODUCTS ||--o{ CAMPAIGNS : triggers
 CAMPAIGNS ||--o{ POSTS : contains
 CAMPAIGNS ||--o{ APPROVALS : requires
 PRODUCTS ||--o| SEARCH_INDEX : projects
 PRODUCTS ||--o{ LEADS : attracts
 BUSINESSES ||--o{ LEADS : receives
```

| Table | Owner | Minimum fields / constraints |
|---|---|---|
| users | T1 | id, identity_provider_subject, status |
| businesses | T1 | id, slug, name, description, public status, locale, location/service area, revision |
| business_members | T1 | business_id, user_id, role; unique pair |
| business_links | T1 | id, business_id, kind, label, safe URL, display_order, public flag |
| social_connections | T1 | business_id, provider, external_account_id, encrypted token reference, scopes, capability/status |
| products | T1 | canonical schema; status, price, availability, revision; published revision snapshot or MVP unpublish-edit-republish |
| assets / product_assets | T1 | asset ID, tenant, storage key, mime type, approval/visibility; link product to same-tenant asset |
| campaigns | T2 | campaign ID, product ID, business ID, source product revision, campaign revision, lifecycle; unique automatic draft per trigger revision |
| posts | T2 | channel, content, schedule, revision, state, provider post ID, idempotency key |
| approvals | T2 (shared authorizer for all domains) | actor, business, action, resource, revision, exact content/schedule fingerprint, expiration, consumed/revoked status |
| agent_sessions | T2 | user/anonymous session, role, business context, provider reference, timestamps; no raw media by default |
| search_index | T3 | product ID, revision, embedding model/version, lexical tokens, filters, visibility/tombstone |
| leads | T3 | product ID, business ID, buyer consent reference, channel, status, timestamps, optional identity |
| referral_events | T3 | anonymous or consented reference, product/business, channel, dedupe key |
| event_outbox / event_deliveries | T1 infra | event envelope, consumer ID, attempts, next attempt, delivered/dead-letter state; unique event/consumer |
| audit_logs / consent_records | T1 infra | scoped actor, resource, action, outcome, consent purpose/time/withdrawal |

State conventions: product draft → pending_review → published → unpublished → archived; campaign generating → draft → approved → scheduled → completed/failed/cancelled, with separate post states draft/approved/scheduled/publishing/published/exported/failed/unknown/cancelled. Lead status referred/contacted/converted/closed; converted requires evidence. Product availability in_stock/out_of_stock/made_to_order/unknown; unknown is not in stock. No negative prices or cross-tenant asset refs. Search results are projections; recheck canonical published state.
