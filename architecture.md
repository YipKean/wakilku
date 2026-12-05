# WakilKu architecture

## What exists

The [buyer plugin](packages/buyer-agent/README.md) serves search and simulated contact tools over Streamable HTTP at /mcp. T3 owns the demo adapter. The catalogue reads come from local fictional records.

| Location | Responsibility |
|---|---|
| [AGENTS.md](AGENTS.md) and [rules.md](rules.md) | Agent workflow and development conventions. CLAUDE.md imports the same instructions. |
| [dev-skills](dev-skills/README.md) | Five portable development skills. This folder has no role in customer-facing agents or application startup. |
| [proposal](proposal/README.md) | Current product plan, lane briefs, acceptance tests and dated decisions. |
| [agamennon-codex](agamennon-codex/README.md) | Imported handoff, initial machine-readable contracts, fictional fixtures and Python validator. |
| [Earlier specification](WakilKu-Project-Specification.html) and [demo plan](WakilKu-Demo-Plan.html) | Telegram design and demo history. The current channel decision resolves conflicting scope. |
| [archive/lanes](archive/lanes/) | Historical A/B/C rehearsal and payment notes. Use the [T1–T3 briefs](proposal/README.md#dedicated-lanes) for current assignments. |
| [Seller demo](packages/seller-agent/README.md) | Loopback web UI, draft conversation, opt-in OpenAI chat and transcription. A separate in-memory T1 fixture feeds T3 search and the [campaign editor](packages/marketing/campaign.mjs). |
| [Telegram](apps/telegram/) | Opt-in private seller bot and separate offline commerce transport tests. |
| [packages/ai-core/server](packages/ai-core/server/) | Shared input screen for online seller turns, [loopback Decision API](packages/ai-core/server/DECISION-API.md) for service callers, scoped mock tool runner and simulated transactional approval. |
| [Live text mock](packages/ai-core/live/README.md) | Browser-safe client and [in-process gateway](apps/live-gateway/mock.mts) for T1 onboarding, T2 seller and T3 buyer. No tools, media or network access. |
| [primitives/link-import](primitives/link-import/README.md) | The CLI and seller snapshot route share a static extractor. It screens the page context and each product through the Decision API before forming a review draft. The CLI also supports bounded URL fetching. |

## Planned application boundaries

- **T1 · Yi Hong** owns authentication, scoped database access, import fetching, catalogue, transactions, outbox and shared infrastructure.
- **T2 · Kean** owns seller setup, Telegram transport, input screening, the shared tool runner, approval service, Live and marketing.
- **T3 · zhi Heng** owns buyer interactions, discovery, explicit contact intent, referrals and leads.

The [channel decision](proposal/decisions/0001-channels.md) places seller setup in the PWA and buyer conversations in Telegram. T3 presents discovery in [dot](proposal/decisions/0003-dot-demo.md). Production identity, catalogue writes and payment services remain open. Local draft confirmation has no authority to publish.

Follow the [protocols](proposal/PROTOCOLS.md) for interfaces and the [integration runbook](proposal/INTEGRATION.md) for ownership, merge order and review. Update this map when a boundary or implementation status changes.
