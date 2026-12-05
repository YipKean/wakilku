# Agamennon

**One business. One link. One AI employee.**

Codex handoff v0.1 • 2026-12-05 • Proposed, not yet team-approved

Agamennon is a voice-first, multimodal AI commerce platform for Malaysian micro and small businesses selling physical products. Sellers retain their existing sales channels. The platform gives them a public business profile, conversational marketing employee, and access to a buyer discovery network. No traditional seller portal; no requirement to migrate to a marketplace.

## Start here

1. Read [AGENTS.md](AGENTS.md) for implementation constraints.
2. Read [product requirements](docs/01-product-requirements.md), [ownership](docs/02-ownership.md), [architecture](docs/03-architecture.md) and [common agreement](docs/04-common-agreement.md).
3. Review [workflow diagrams](docs/05-workflows.md), [Live API protocol](docs/06-live-protocol.md), [security](docs/07-security.md) and [integration strategy](docs/08-integrations.md).
4. Use `contracts/` as the initial machine-readable agreement. Read [contract guide](contracts/README.md) and [data model](docs/09-data-model.md).
5. Follow [implementation plan](planning/implementation-plan.md), [backlog](planning/backlog.md), [acceptance tests](planning/acceptance.md) and [decision register](planning/decisions.md).
6. Paste [CODEX_START.md](CODEX_START.md) into Codex. Start with the vertical slice and contracts, not the entire roadmap.

## Three owners

| Track | Owner | Domain | Outcome |
|---|---|---|---|
| T1 Digitise | Yi Hong | Business identity, catalogue, public profile, infrastructure | Seller has a structured digital presence |
| T2 Promote | Kean | Seller agent, marketing, shared voice/camera gateway | Seller launches a product and campaign conversationally |
| T3 Connect | zhi Heng | Buyer agent, search, recommendations, leads | Buyer discovers a local product and contacts seller |

## First vertical slice

Onboard a fictional home baker → add Matcha Cookies, RM28/10 pieces using voice and camera → review and publish product → event creates campaign draft and updates discovery → approve marketing content → publish via an eligible connected account or export manual posting material → buyer searches by voice → opens WhatsApp handoff. Record referral separately from confirmed sale.

## Package status

This is a **specification and implementation handoff**, not a working application. No external service has been provisioned, no API credentials exist, no production integration has been tested, and no team approvals are implied. Sample business/product/lead records are fictional. The original chat supplied the product direction; the file package resolves several technical ambiguities into explicit proposed defaults. See `planning/decisions.md`. Provider API details, legal obligations and pricing need verification before launch. There is no dependence on inaccessible shared-chat links.

## Suggested repository layout after scaffolding

```
apps/web/             # shared PWA; seller, buyer, public routes
apps/api/             # modular HTTP API and domain composition
apps/live-gateway/    # persistent realtime runtime
apps/worker/          # outbox delivery and marketing jobs
apps/mcp-server/      # optional external host adapter
packages/contracts/   # generated/shared types and validators
packages/database/    # migrations and typed persistence
packages/auth/        # identity and tenant context
packages/ui/          # shared conversational components
packages/business/    # T1 business/catalogue/links
packages/integrations/# T1 social connectors
packages/ai-core/     # T2 provider adapter and tool execution
packages/seller-agent/# T2 seller orchestration
packages/marketing/   # T2 campaigns/posts/approvals
packages/buyer-agent/ # T3 buyer orchestration
packages/discovery/   # T3 search/indexing/leads
packages/events/      # versioned event delivery utilities
packages/test-fixtures/
```

Use actual GitHub handles in CODEOWNERS after assigning the three owners. Do not initialize multiple independent application repositories unless all owners approve an ADR.
