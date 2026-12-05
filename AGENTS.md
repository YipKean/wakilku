# WakilKu agent entry point

For the T3 buyer demo, start with the [dot decision](proposal/decisions/0003-dot-demo.md) and run the [buyer plugin tests](packages/buyer-agent/README.md).

Run `git status -sb`. Read [rules.md](rules.md) and consult [architecture.md](architecture.md) for ownership and dependencies. Select the matching [team skills](dev-skills/README.md) and read their SKILL.md files directly. Use Engineering Principles and Ponytail for code, Design Principles for UI, Humanizer for English copy and Chinese Humanizer for Chinese copy. Project decisions take precedence over examples from other repositories.

Read the [central proposal](proposal/README.md), [protocols](proposal/PROTOCOLS.md), [integration runbook](proposal/INTEGRATION.md) and your assigned lane card. The [input screen](proposal/decisions/0002-input-screen.md) is implemented in isolation. Run `node --test packages/ai-core/server/decisions.test.mjs` for changes to it. The application remains planned. Planning requests do not authorise scaffolding or provider calls.

- The current user instruction and recorded team decisions govern scope. The earlier HTML captures confirmed Telegram decisions. The [hybrid decision](proposal/decisions/0001-channels.md) governs channel scope and overrides conflicting imported exclusions. Use [hybrid acceptance](proposal/ACCEPTANCE.md). Resolve conflicts in a dated ADR under proposal/decisions before implementing them. Include decision, owners, affected interfaces and tests.
- For shared platform work read the [imported instructions](agamennon-codex/AGENTS.md), [agreement](agamennon-codex/docs/04-common-agreement.md), [contract guide](agamennon-codex/contracts/README.md), [decisions](agamennon-codex/planning/decisions.md) and [acceptance tests](agamennon-codex/planning/acceptance.md). Use the reviewed contract SHA. Treat imported starter prompts as reference material.
- Astra assigns a base, allowlist and tests. Luna works within that packet and returns evidence. Astra reviews the combined candidate. Shared changes go through the owning lane and affected reviewers. Never change another lane's files to make a test pass.
- Preserve role isolation, human confirmation and truthful outcomes. Keep secrets and real customer data out of fixtures, prompts, audit logs and review evidence.
- From the repository root run `python3 agamennon-codex/scripts/validate_contracts.py` with jsonschema and format checkers installed. This checks seed examples and references only. Report application and provider tests separately.
