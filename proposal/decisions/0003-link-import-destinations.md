# Link-import prototype and social destinations

Date: 2026-12-05. Scope: this branch's prototype, requested by Yi Hong. Shared application contracts remain subject to the C7 review.

## Decision

Integrate `codex/wakilku-team-handoff` through `8db08cc`. Preserve the local authority safeguards and adopt the handoff's hybrid channel plan for application integration. The earlier Track 01 plan remains demo background. Current user instructions govern the link-first prototype.

Keep `primitives/link-import` as an isolated T1 experiment. It is not the frozen C7 contract or a replacement for T2's planned setup extractor. It lacks source item identity, fetch timestamps, shop scope, persistence, and reimport diffs required for H01. T1 and T2 must reconcile those interfaces before application wiring.

Add `socialDestinations: Sourced<string>[]` alongside `orderingDestinations` in the prototype result. Instagram, Facebook, and TikTok links can come from page anchors or the supplied source URL. Retain source evidence and deduplicate exact URLs. A social link does not satisfy the missing ordering-destination field, prove account ownership, grant posting access, or authorize a buyer handoff.

This primitive only collects private candidates. Seller review verifies intended destinations. T3's eventual Telegram rendering must enforce explicit buyer intent under C8/H03/H04. No Telegram behavior or shared wire schema changes in this increment.

## Ownership and verification

T1 owns the fetcher and prototype result. T2 owns the planned setup extractor and shared runner. T3 owns buyer contact intent and referrals. No other lane's implementation is modified.

Verify supplied social URLs, page links, duplicate links, misleading host suffixes, unsafe schemes, and credential-bearing URLs through the import entry points. Run the primitive's typecheck and tests, the imported input-screen tests, and the seed-contract validator. These checks do not establish live provider integration or hybrid application acceptance.

## Integration checks

- `npm --prefix primitives/link-import run typecheck` and `npm --prefix primitives/link-import test`: passed, including nine behavior tests.
- `npx --yes --package=node@22 node --test packages/ai-core/server/decisions.test.mjs`: six offline tests passed. The plain command under local Node 20.18.1 failed to load `.mts`; use Node 22 with native TypeScript support for this suite.
- `uv run --with jsonschema python agamennon-codex/scripts/validate_contracts.py`: seed validation passed.
- `python3 dev-skills/humanizer/scripts/validate-package.py`: imported package validation passed.

No provider calls, social posting, or application acceptance runs were performed.
