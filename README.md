# WakilKu

The local Decision API screens seller, buyer and imported text for prompt injection and commerce-policy bypasses. Start it and try a request with the [Decision API guide](packages/ai-core/server/DECISION-API.md).

Run the [local seller demo](packages/seller-agent/README.md) with Node 24. Chat drafts stay in memory. The import and buyer walkthrough uses a fictional catalogue.

The [ChatGPT dot buyer demo](packages/buyer-agent/README.md) runs locally as a read-only MCP plugin. It uses the fictional catalogue fixtures.

Start with the [central proposal](proposal/README.md) for the product decision, comparison and three lane briefs. Agents start at [AGENTS.md](AGENTS.md). Astra uses the [integration and final review runbook](proposal/INTEGRATION.md).

The [5 December handoff](agamennon-codex/README.md) and [earlier Telegram specification](WakilKu-Project-Specification.html) are source material. The local seller demo uses the [input screen](proposal/decisions/0002-input-screen.md) for OpenAI-assisted turns. The integrated application remains planned.

Teammates can use the [five project skills](dev-skills/README.md) directly from this checkout. See the [development rules](rules.md) and [architecture map](architecture.md).
# Local verification runtimes

The isolated link-import primitive supports Node 20.18.1 or newer. The input-screen tests import `.mts` directly and need native TypeScript support. On a Node 20 checkout, run `npx --yes --package=node@22 node --test packages/ai-core/server/decisions.test.mjs`. See the [integration checks](proposal/decisions/0003-link-import-destinations.md).
