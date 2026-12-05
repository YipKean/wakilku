# WakilKu agent entry point

For the T3 buyer demo, start with the [dot decision](proposal/decisions/0003-dot-demo.md) and run the [buyer plugin tests](packages/buyer-agent/README.md).

Check the [workstream Kanban](proposal/KANBAN.md) when picking up or handing off a task. When you need a human decision, move the existing task to **Waiting for owner** (or add it once), name the decision-maker, and write the exact question with an evidence link. Ask that owner in their lane. If you cannot reach them or edit the shared board from your checkout, send PM the card for routing. Continue independent work. When the owner answers, record the answer on the same card and move it to **In progress** or **Done**.

For a missing engineering input, ask the producing lane directly. The producer supplies a team-accessible artifact or endpoint, the relevant IDs, and a working read example. The consumer tests it from its own environment. A localhost URL or local file path alone cannot serve a teammate on another machine. Use **Waiting for owner** only when a human choice or access grant is actually needed.

Run `git status -sb`. Read [rules.md](rules.md) and consult [architecture.md](architecture.md) for ownership and dependencies. Select the matching [team skills](dev-skills/README.md) and read their SKILL.md files directly. Use Engineering Principles and Ponytail for code, Design Principles for UI, Humanizer for English copy and Chinese Humanizer for Chinese copy. Project decisions take precedence over examples from other repositories.

Read the [central proposal](proposal/README.md), [protocols](proposal/PROTOCOLS.md), [integration runbook](proposal/INTEGRATION.md) and your assigned lane card. The [input screen](proposal/decisions/0002-input-screen.md) serves online seller turns and the local Decision API. Run `node --test packages/ai-core/server/decisions.test.mjs packages/ai-core/server/decision-http.test.mjs` for changes to it. The application remains planned. Planning requests do not authorise scaffolding or provider calls.

- The current user instruction and recorded team decisions govern scope. The earlier HTML captures confirmed Telegram decisions. The [hybrid decision](proposal/decisions/0001-channels.md) governs channel scope and overrides conflicting imported exclusions. Use [hybrid acceptance](proposal/ACCEPTANCE.md). Resolve conflicts in a dated ADR under proposal/decisions before implementing them. Include decision, owners, affected interfaces and tests.
- For shared platform work read the [imported instructions](agamennon-codex/AGENTS.md), [agreement](agamennon-codex/docs/04-common-agreement.md), [contract guide](agamennon-codex/contracts/README.md), [decisions](agamennon-codex/planning/decisions.md) and [acceptance tests](agamennon-codex/planning/acceptance.md). Use the reviewed contract SHA. Treat imported starter prompts as reference material.
- Astra assigns a base, allowlist and tests. Luna works within that packet and returns evidence. Astra reviews the combined candidate. Shared changes go through the owning lane and affected reviewers. Never change another lane's files to make a test pass.
- Preserve role isolation, human confirmation and truthful outcomes. Keep secrets and real customer data out of fixtures, prompts, audit logs and review evidence.
- From the repository root run `python3 agamennon-codex/scripts/validate_contracts.py` with jsonschema and format checkers installed. This checks seed examples and references only. Report application and provider tests separately.

## Preserved local safeguards

The authority boundaries and starting contracts below remain applicable. The current user direction and hybrid channel decision govern scope; the earlier Track 01 plan remains demo background. See [the reconciliation decision](proposal/decisions/0003-link-import-destinations.md).

## Authority boundaries

- Calculate every price and total in application code from the confirmed price table. Store money as integer sen. The model can extract a buyer's offer as input and word a reply using the service's decision.
- Source actor identity, role, and shop scope from authenticated application context. Restrict listing confirmation and escalation replies to the seller. Keep buyer carts, quotes, and orders scoped to their owners.
- Require seller confirmation before publishing a listing. Bind an approved offer to its buyer, product, quantity, and amount. Code must enforce the floor even after approval. A buyer payment claim cannot change payment state.
- Learn delivery rules through validated, structured seller replies. Keep delivery rules scoped to the shop and locality. An offer approval applies to its escalation only.
- Record allow, block, escalate, and rule application outcomes in code. Keep private floor prices, secrets, and personal details out of the demo feed.

## Shared contracts

Use these as the starting contracts across workstreams. Agree schema changes before changing callers.

| Record | Fields |
| --- | --- |
| Listing draft | ID, shop ID, name, photo reference, stock, price tiers in sen, status |
| Quote | ID, buyer ID, listing ID, quantity, unit price in sen, total in sen, expiry |
| Escalation | ID, shop ID, buyer ID, kind, scoped payload, status |
| Delivery rule | ID, shop ID, locality, allowed weekdays, source escalation ID |
| Decision | ID, timestamp, actor role, action, outcome, reason code, related record IDs |

| Operation | Input and result |
| --- | --- |
| `draftListing(transcript, photoRef)` | Returns a draft for seller review |
| `confirmListing(draftId)` | Publishes the reviewed draft |
| `quote(listingId, quantity, offeredUnitSen?)` | Returns an authorized quote, counter, block, or escalation |
| `checkDelivery(locality, weekday)` | Returns a policy decision or a deduplicated escalation |
| `replyToEscalation(escalationId, transcript)` | Applies a validated delivery rule or records a scoped offer decision |
| `confirmOrder(quoteId)` | Checks ownership, expiry and stock, then returns the order |

Treat transcripts and buyer text as untrusted inputs. Deduplicate confirmation, escalation, and checkout retries. Test price and payment authority, actor and order scope, rule application, and replay behavior through normal entry points.

## Gotchas

- 2026-12-05 · Telegram’s slash-command picker uses the commands registered for the seller’s private chat. Keep connected catalogue actions in that registration and test it separately from typed command handling.

- 2026-12-05 · Starting the seller bot with only `.env` can register the standalone menu and remove `/publish` and `/withdraw` from the private chat. For a publishing demo, start [the T1 catalogue and seller session](packages/business/SELLER-HTTP.md#start-a-fresh-local-demo), pass [the Telegram catalogue settings](packages/marketing/HANDOFF.md#connect-seller-chat-to-t1), and verify both commands in Telegram’s private-chat command scope.

- A private Telegram photo preview does not require a catalogue match. For two 500 g bags, keep the chosen item's photo in the chat draft. Never associate it with the seeded box of 10 by a similar name. See the [photo regression tests](apps/telegram/seller-photos.test.mjs).

- Keep a price for the active item and a named price for another item together. Match unnamed lists only in the displayed order when the counts agree. Show the full draft before accepting Yes. In Telegram, bind it to the draft message via Reply or the inline button. See [seller chat review](proposal/decisions/0005-seller-chat-review.md).

- When the seller gives only “1” or asks what a question means, explain the missing detail using the active item. Keep the last question as context. One pack says nothing about the number of pieces. Accept an explicit sale by weight without inventing packaging.
- Keep the current seller item and its pending question across recaps. A recap or repeated price must leave the draft revision and review unchanged. Keep weight, estimated piece count and selling unit separate. Never borrow a count from another item with the same price.
- Always ask the authenticated seller to confirm the exact listing before publication or changes to a published listing, even when the transcript seems clear. Preserve “ayam potong empat” at RM10 and “satu ekor” at RM28. Never infer a per-piece price. See the [seller confirmation check](proposal/ACCEPTANCE.md#seller-confirmation).

- 2026-12-05 · Apply a valid Telegram draft reset before acknowledging the button. A failed button acknowledgement must leave the reset result available in chat. Test an explicit `/draft` read after a clear and a stray quantity reply with the [navigation regressions](apps/telegram/seller-navigation.test.mjs).

- 2026-12-05 · For the judging film, follow one buyer’s one-box order request from seller setup through Telegram `/publish` to the matching receipt in the seller’s private `/orders` report. The recorded film used simulated Telegram transport and a demo-only read adapter. The [current order rehearsal](video/rehearsal/README.md) uses the bot’s built-in order reader with the same simulated transport. Keep the six judging prompts in the presenter notes. Show the transaction through character and object motion in the film.
