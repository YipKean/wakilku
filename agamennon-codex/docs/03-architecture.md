# Architecture

Proposed modular monolith for core domain logic, with separate long-running realtime gateway and background worker as runtime requirements warrant. This is not three separate microservices. Shared domain interfaces are callable within the modular backend and exposed through authorized HTTP adapters; separate runtimes use authenticated APIs or queue consumers rather than direct domain writes. Public storefront is served by the web app, not an external integration.

```mermaid
flowchart TD
  Seller[Seller: chat / voice / camera] --> Web[Shared mobile-first PWA]
  Buyer[Buyer: chat / voice / camera] --> Web
  Visitor[Public visitor] --> Web
  Web -->|HTTPS REST / text stream| API[API gateway / auth]
  Web <-->|WSS audio / image / events| Live[Shared Live gateway - T2]
  Live <-->|Provider WSS| Gemini[Gemini Live API]
  Live -->|Authorized tool calls| Tools[Tool registry / executor]
  External[Compatible external AI host] <-->|MCP Streamable HTTP + OAuth| MCP[MCP adapter - T1]
  MCP --> Tools
  API --> Tools
  API --> Domains
  Tools --> Domains
  subgraph Domains[Core modular backend]
    T1[Track 1: identity / catalogue / links]
    T2[Track 2: seller / campaigns / approvals]
    T3[Track 3: buyer / discovery / leads]
  end
  Domains --> DB[(PostgreSQL + pgvector + outbox)]
  Domains --> Storage[(Object storage)]
  DB --> Worker[Outbox / job worker]
  Worker --> Domains
  T2 -->|Authorized publish request| Connector[T1 social connectors]
  Connector <--> Social[Instagram / Facebook / TikTok if approved]
  Web --> Handoff[WhatsApp / Shopee / seller site]
```

## Protocol selection
| Boundary | Protocol |
|---|---|
| Browser to core API | HTTPS REST JSON, OpenAPI 3.1; SSE or fetch streaming for text chat |
| Browser to live gateway | Authenticated WSS, versioned JSON controls, binary audio or JSON base64 media per initial adapter |
| Gateway to AI provider | Provider-native WebSocket/session API; provider-specific adapter |
| Domain to domain | Typed interfaces in same process; authorized API across runtime boundary |
| Background delivery | Transactional outbox, versioned JSON domain events, retryable job queue |
| External AI clients | MCP JSON-RPC over Streamable HTTP, compatible OAuth authorization |
| Social platforms | Official provider OAuth, REST, signed webhooks where supported |

## Proposed stack
TypeScript, pnpm workspace, Next.js/React PWA, Tailwind/shadcn UI, Fastify/Node.js core, Supabase-compatible PostgreSQL/Auth/Storage, Zod or JSON Schema validators, Gemini Live via Google GenAI SDK, Inngest or equivalent durable jobs, pgvector, shared embedding strategy, official TypeScript MCP SDK, GitHub Actions, Vitest, Playwright, OpenTelemetry/Sentry. Choose deployment host with persistent WSS support; static/serverless-only request handlers are insufficient for indefinite realtime sessions. Use provider-independent interfaces; do not implement two live providers initially. Actual SDK versions and model identifiers TBD.

## Data consistency
Product service is canonical. Published product changes emit revisioned events in the same database transaction. Search index and campaign are derived data; buyer results must be checked against current public record before returning/handoff. Consumers dedupe event IDs, handle stale revisions, retry boundedly, and dead-letter failures. Never rely on a job queue alone for durability if outbox recording fails. Public page can read canonical data directly; cache invalidation if used.

## Runtime and environments
Local with mock providers, staging with test accounts, production only after approval/security review. Use separate credentials/databases; CI builds, lints, typechecks, validates contracts and runs tests. Server logs correlation IDs, job status, provider latency, tool failures; redact sensitive content. Monitor rate limits, model costs, queue depth, stuck jobs and search freshness. Backup DB and test recovery before production. No secrets in repository.
