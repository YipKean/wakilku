# Astra's dispatch and integration runbook

[Central proposal](README.md) · [Protocols](PROTOCOLS.md) · [Acceptance matrix](../agamennon-codex/planning/acceptance.md)

## Roles and write access

Astra plans the dependency order, issues small tasks to Luna, resolves overlap with the human owners, coordinates integration and reviews the exact final candidate. Luna implements and tests one task per branch. Human owners approve scope and interface decisions. Agent review never substitutes for their approval.

All application paths below are proposed. T1 sets up the workspace and freezes actual paths at M0. Each lane owns its colocated tests. A shared component has one writer even when all three review it.

| Writer | Exclusive surfaces |
|---|---|
| T1 | Root manifests, lockfile, CI, environment examples, API and worker composition, web shell, public and onboarding routes, shared UI, database/migrations, auth, business, commerce, import fetcher, integrations, events, shared contracts, fixtures, E2E harness, optional MCP transport |
| T2 | Seller routes, setup extractor, Telegram transport and seller callbacks, shared Live client, gateway, AI/tool runner, shared approval service, seller agent, marketing and marketing job handlers |
| T3 | Telegram buyer handlers, intent gate, buyer routes, buyer agent, discovery, contact/consent and indexing handlers |
| Astra | Proposal, decision/dispatch records and candidate review. Route code fixes back to the owning lane. |

T1 owns consent storage and audit. T3 owns the consent experience and calls T1’s service. T1 registers exported lane handlers in the API/worker. T2 registers role tools in the runner. T2/T3 submit table and dependency requests to T1 before touching shared files. T1 alone allocates ordered migrations, updates shared dependencies, regenerates types and lockfile, and tests both a clean database and an upgrade. Keep domain writes in their owning service.

## Dispatch order

| Gate | Start together after dependencies land | Exit evidence |
|---|---|---|
| M0 | T1.0 first establishes workspace and interface stubs. T2.0 and T3.0 then build mocks in parallel. T1 folds reviewed C1–C9 decisions for the slice into the shared freeze. | Scope decision, contract SHA, fixtures, typed ports, CI and exact check/reset commands. All lanes consume the same versions. |
| M1 | T1.1, T2.1 and T3.1 from the same M0 commit. Use contract-tested fakes at missing boundaries. | T1 wires real persistence, PWA import, review, publication, two consumers, Telegram queries and gated contact (H01–H04). One product ID throughout. |
| M2 | Freeze C9. T1.2 supplies commerce services, T2.2 seller voice and callbacks, T3.2 buyer actions. | H05–H08 pass on the combined Telegram path. |
| M3 | T2.3 supplies Live and export, T3.3 buyer voice and consent, T1.3 onboarding Live and failure tests. | Repeatable P0 scenario and negative tests on the integrated commit. |
| M4 | Optional provider, buyer visual and MCP PRs after P0 | Separate evidence and flags. Disabled integrations leave P0 usable. |

Track [screening tasks G0–G4](decisions/0002-input-screen.md) alongside the lane milestones. At M0 prioritise C1–C3, C5, C7–C8 and minimal campaign consumption. Freeze full C4/C6 before M3. Split M2 into pricing → exception → cart/quote → order → payment PRs. T2/T3 work against T1 mocks while each service lands. Start with M0/M1 only. The pulled four-week estimate is illustrative. For a six-hour session, reserve the final hour for rehearsal, freeze features before it and report the highest gate actually passed.

## One task per Luna session

Astra keeps a single ledger in the integration PR or local review notes. Use one row per task with ID, owner, base SHA, contract SHA, status, branch/PR, evidence and blocker. States are queued → ready → working → review → integrated. Mark blocked with the needed decision and resume from a new agreed base.

Copy this packet and fill every field before dispatch. Split a lane milestone into smaller tasks if it needs multiple independent changes.

```text
Task ID / lane / human owner =
Outcome and exclusions =
Base SHA / contract SHA / branch / worktree =
Read = AGENTS.md + lane card + named contracts and acceptance IDs
Allowed files / dependencies already merged =
Inputs and outputs = operation, fixture, error case
Acceptance IDs / exact commands / expected results =
Return = HEAD SHA, changed paths, commands + results, mock/real, gaps, next dependency
If a human decision is needed = update the task in proposal/KANBAN.md to Waiting for owner. Include the decision-maker, the question and the evidence link in the handoff. Record their answer on the same card.
```

Luna checks the base and working tree, edits only the allowlist, tests success and failure, then returns one focused commit. If a shared shape is missing, report the smallest proposed change, affected consumers and failing example. Continue independent work against approved interfaces. Never quietly add a second schema, gateway or fake success.

## Merge protocol

1. T1 lands the reviewed M0 foundation first. Astra records the base SHA. Give concurrent tasks separate worktrees and branches, e.g. `codex/t2-1-draft`. The imported agreement proposes feat/tN-* and fix/tN-* for human branches. Record the agent branch convention at M0. Never run parallel writers in one checkout.
2. For a contract change, land an additive contract PR first with fixtures, validators and consumer tests. Affected owners review. Breaking changes need all three owners and a versioned migration plan. Add the new form, migrate readers and writers, then remove the old form separately. Pause only dependent tasks.
3. Merge small PRs into a short-lived integration branch in dependency order. Typical M1 order is T1 persistence → T2 seller/consumer → T3 discovery/contact → T1 composition and E2E. Independent PRs may swap order. Keep main protected.
4. Before each merge, update the task from the integration tip. The owner resolves conflicts and reruns focused tests. Regenerate generated files from source. T1 resolves lockfile and migration ordering. Run full CI on the combined tree after each merge.
5. If a regression appears, stop dependent merges. Fix in the owning lane or revert the isolated PR on the integration branch. For applied migrations use a reviewed forward repair. Rerun the failed gate and dependent tests.
6. Astra reviews the candidate SHA against the intended main base. If either changes, rerun affected checks and renew the review. Promote the reviewed tree through the team's PR process and tag only a verified checkpoint.

## Final review by Astra

- Inspect the full diff, ownership, recorded decisions and contract compatibility. Reproduce checks from a clean checkout. M0 must supply install, codegen drift, lint, typecheck, build, unit, contract, database, E2E and demo-reset commands. None exist for the application yet.
- Reset only isolated fictional data. Start without the published cookie fixture. Run the same story twice. Verify authoritative rows, outbox, consumer effects, audit, current public views and referral count. Preserve a redacted recording of an actual passing run.
- Exercise cross-tenant and buyer-as-seller access, stale/replayed confirmations, duplicate/reversed events, failed consumer retry, withdrawal during search, changed campaigns, revoked consent, interruption, reconnect and provider outage.
- Review [H01–H08](ACCEPTANCE.md) first. Report A01–A09 and A11–A16 individually for P0. Separate A10, A17 and real publishing. A mock transport proves wiring only. A missing real voice/camera demonstration leaves the corresponding Live criteria open.
- Return PASS or CHANGES REQUIRED for the named milestone and SHA. List findings with file/line, owner and retest. Record each test as passed, failed, blocked or unrun with command, environment and mock/real mode. No P0 sign-off with an unmet P0 criterion.
