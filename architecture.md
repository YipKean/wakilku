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
| [packages/ai-core/server](packages/ai-core/server/) | Isolated TypeScript input screen, offline tests and opt-in provider evaluation. |
| [primitives/link-import](primitives/link-import/README.md) | Isolated URL-to-review-draft experiment with sourced fields, ordering and social links, bounded fetching, and offline tests. Not yet wired into C7 or the application. |

## Planned application boundaries

- **T1 · Yi Hong** owns authentication, scoped database access, import fetching, catalogue, transactions, outbox and shared infrastructure.
- **T2 · Kean** owns seller setup, Telegram transport, input screening, the shared tool runner, approval service, Live and marketing.
- **T3 · zhi Heng** owns buyer interactions, discovery, explicit contact intent, referrals and leads.

The [channel decision](proposal/decisions/0001-channels.md) places seller setup in the PWA and buyer conversations in Telegram. Both use the same catalogue. The [input screen](proposal/decisions/0002-input-screen.md) can stop a turn before agent processing. Domain services independently enforce permissions and confirmation. No channel, database or payment service is wired to the prototype.

Follow the [protocols](proposal/PROTOCOLS.md) for interfaces and the [integration runbook](proposal/INTEGRATION.md) for ownership, merge order and review. Update this map when a boundary or implementation status changes.
