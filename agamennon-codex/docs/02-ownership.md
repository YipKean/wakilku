# Three project owners

- Owner 1 (T1 Digitise) — Yi Hong
- Owner 2 (T2 Promote) — Kean
- Owner 3 (T3 Connect) — zhi Heng

| Domain | Lead | Interfaces / responsibility |
|---|---|---|
| Business identity, auth, memberships, public page, catalogue, assets | T1 Digitise | Business/product/link APIs; profile visibility; authoritative data |
| Social OAuth connectors | T1 | Authorized connector operations, token vault, provider response normalization |
| Shared database, migrations, API composition, CI/CD, MCP transport | T1 | Coordinate shared services; integrate registered tools |
| Shared PWA shell and UI primitives | T1 | T2/T3 own their route experiences; common controls collaboratively reviewed |
| Seller agent, campaign/content generation, approval, schedule, analytics | T2 Promote | Marketing APIs, event handlers, publishing workflow; invokes T1 connectors |
| Shared AI and Live gateway | T2 | Role-based session config, audio/video handling, provider adapter, server tool runner; T1/T3 consume |
| Buyer agent, semantic/visual search, comparison, leads | T3 Connect | Buyer APIs, discovery index, handoff, measured attribution |
| Shared contracts / security / end-to-end tests | All | Affected owners review; all approve breaking changes |

T1 emits product/business events, T2 consumes product events and creates campaign drafts, T3 consumes events to update search. T3 emits lead events for seller notification without unauthorized PII. Each domain writes its own tables only, though all can run in one process and use one database. T1 coordinates migrations rather than owning all domain logic.

## Track acceptance
- T1: authenticated seller sets up business, safe links, public page and published catalogue; cross-tenant access denied; emits reliable events; eligible social connection or clearly labeled manual fallback.
- T2: seller manages products through chat, real-time voice and live camera; shared tool calls create draft; user approves publication; campaign generation, content review and export/publishing work; no unapproved external side effects.
- T3: buyer searches published products via text and voice; price/location/availability filters grounded; visual matching stretch; contact handoff and consent-aware leads, no claim of sale without evidence.

## Parallel working agreement
Use shared fixtures on day one. Agree schema, tool definitions, event names, session configuration and ownership before implementation. T2 and T3 do not wait for full T1 implementation: use mock service adapters with contract tests. T1 and T3 do not create competing Live providers. Integrate frequently; each owner must demonstrate a piece of one continuous story, not three disconnected demos.
