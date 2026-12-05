# Protocols for PWA setup and Telegram commerce

[Central proposal](README.md) · [Integration and review](INTEGRATION.md)

These are proposed implementation rules. The [contract directory](../agamennon-codex/contracts/) contains the only machine-readable seed. T1 coordinates changes there in a dedicated PR. Generate types and runtime validators into packages/contracts. Never fork a schema into a lane.

Imported A03 uses ambiguous shorthand. Assert price_minor = 2800 sen, currency = MYR, unit = box and quantity_per_unit = 10. Display RM28.00 per box.

## M0 contract work

Freeze only the operations needed by the next milestone. A freeze means reviewed schemas, examples, negative tests and a shared Git SHA. Unspecified operations stay disabled.

| ID | Lead + reviewers | Gap in the pull | Required output before use |
|---|---|---|---|
| C1 | T1 + T2/T3 | 23 optional placeholder request bodies, generic success data, no declared conflict or retry headers | Typed requests, responses, public projections, headers and error cases for the slice. Keep both public GET overrides. Define constrained guest credentials for buyer chat/search/Live and ownership checks for leads. |
| C2 | T1 + T2 | create_product_draft rejects unit and quantity_per_unit. Product requires both. Most tools have no I/O schema. | Extend draft input and test box/10 end to end. Define missing-field prompts, validated defaults and asset ownership. Freeze enabled tool I/O, challenge issuance, expiry, consumption and revision checks. |
| C3 | T1 + T2/T3 | Event data is an arbitrary object. No consumer delivery contract. | Type publication, update, withdrawal and business visibility payloads. Specify per-consumer retry, replay and version tests. |
| C4 | T2 + T1/T3 | Live frames exist. Session HTTP bodies and limits are unspecified. | Typed ticket exchange, permissions, audio formats, size/rate/time limits and mock client. Register buyer tools via T3's adapter. |
| C5 | T3 + T1/T2 | Handoff route requires a lead ID. Anonymous referral must work without a lead. Fixture contact is example.com. | Agree a separate anonymous contact operation and minimal referral event/record. Define lead consent, revocation and safe destination checks. Use a simulated destination in tests. |
| C6 | T2 + T1 | Campaign approval/export and connector outcomes lack concrete schemas. | Define campaign revision, content digest, channel, schedule, export result and stale-source handling. Freeze provider jobs, reconciliation and callbacks separately before enabling real posting. |
| C7 | T1 + T2 | No import contract | Source permissions, fetch limits, candidate/diff schema, provenance and failure fixtures. |
| C8 | T2 + T1/T3 | No Telegram adapter or request gate | Scoped context, query projection, intent evidence, callback binding and delivery outcomes. |
| C9 | T1 + T2/T3 | No transaction schemas | Separate stock, policy, exception, cart, quote, order and payment contracts. Freeze expiry/quota values, state transitions and negative tests before M2. |

## Request and approval path

Follow the [table ownership map](../agamennon-codex/docs/09-data-model.md). T1 authenticates users and owns membership, audit and consent storage. T2 owns the shared approval service and approvals table. T3 owns referral and lead records. At M0 freeze transaction-aware ports. For publication T1 starts a transaction and calls T2's approval service within it. For lead sharing T3 calls T1's consent service within its transaction. Each service writes only its own tables. No network round trip between approval consumption and the domain write.

1. PWA sends JSON under /v1. Use snake_case, UUIDs, UTC ISO timestamps, Asia/Kuala_Lumpur for display, BCP 47 locales and integer MYR sen. Trace with X-Request-ID and return meta.request_id. Derive identity, membership and resource access on the server. A business ID in a path is a selector only.
2. Apply the [input screen](decisions/0002-input-screen.md) before agent processing. Telegram, PWA text, Live and optional MCP use the same role-checked tool runner. T2 owns execution, each lane supplies its handlers. Validate inputs and minimise outputs. Treat prompts, camera text and catalogue copy as untrusted. Keep tokens, private buyer data and raw media out of traces.
3. The agent prepares a private draft. Show exact values and changes. For seller changes to authoritative records, publication, marketing execution or identity sharing, require an authenticated confirmation or scoped consent. A transcript, model tool call or rendered card alone cannot approve.
4. Scope Idempotency-Key to actor, tenant and operation. On confirmation, authorise access first and serialise concurrent attempts on the key. An identical completed request returns its stored outcome before revision or challenge expiry checks. Reuse with changed payload returns 409.
5. For a new request verify the short-lived server challenge against actor, tenant where applicable, action, resource, expected_revision and exact reviewed changes. Include content, channels and schedule for campaigns. Reject expired or consumed challenges. A stale revision returns 409. Reload and reconfirm after edits. Commit the mutation, challenge consumption, audit, retry result and any outbox row together. Render amounts and outcomes from committed data.

## Publication and fanout

T1 owns the catalogue. Proposed lifecycle is draft → pending_review → published → unpublished. Edit privately after withdrawal and republish through review. Archived is hidden. Advance revision on every state/content change. Public reads require both product and business to be published.

| Step | Producer → consumer | Observable result |
|---|---|---|
| Draft | T2 → T1 via create_product_draft | Private product. product.created.v1 cannot trigger public discovery or marketing. |
| Confirm | PWA → T1 POST /v1/products/{id}/publish | One committed revision and one product.published.v1. See the [example](../agamennon-codex/contracts/examples/product-published.json). |
| Deliver | T1 worker → registered consumers | Preserve event_id, event_type, schema_version, source, occurred_at, business_id, correlation_id and data. Publication data carries product_id and revision. |
| Consume | T2 marketing and T3 discovery independently | One campaign draft per published revision and one current index entry. A failing consumer cannot block the other. |
| Withdraw or change | T1 → T2/T3 | Invalidate stale campaign work and refresh/remove discovery entries. Canonical reads hide withdrawn records immediately. |

Deliver at least once. Commit each consumer's effect and deduplication marker together. Track (consumer, event_id) and the highest applied revision per resource, including removal tombstones. On a gap, reload canonical state. Recheck visibility and revision before acting. Retry failures with bounded backoff, quarantine exhausted deliveries and replay with the same ID. Never overwrite newer state.

## Live session

The PWA uses WSS. Telegram voice notes use T2’s transcription adapter and the same tool runner. A voice note does not demonstrate a realtime session. Follow the [frame specification](../agamennon-codex/docs/06-live-protocol.md). POST /v1/live/sessions selects onboarding, seller or buyer plus locale and modalities. T2 checks server permissions, returns session_id, ws_url and a short-lived single-use ws_ticket bound to origin and identity. Send the ticket in session.authenticate over WSS. Wait for session.ready.

Each sender increments seq independently in {v, type, session_id, seq, payload}. Show mic/camera state, request explicit permission and stop tracks on close. Persist only a deliberately saved product photo. input.interrupt clears playback and suppresses stale turn_id output. ui.action opens a review card. Confirm through REST. Reconnect with a fresh ticket, reload committed state and never replay writes. Offer text on denial, disconnect or provider failure.

## Distribution and contact

T2 creates a campaign draft on publication. Review and approve the exact content before export. A link grants no posting rights. For connected posting, T1 checks eligibility and current scopes, T2 rechecks approval and source revision at execution. Require provider confirmation before reporting publication. Reconcile ambiguous timeouts before retrying.

T3 treats the index as candidates only. Check current visibility, price, unit, service area and availability before returning a recommendation and again at handoff. If terms changed, show them and request a fresh choice. Validate the destination. Apply C8 before showing contact options in chat. Record a referral only on observable activation. Share identity only with separate, revocable consent. Keep lead.created.v1 free of identifying data. A click proves neither message delivery nor sale.

## Seller setup and import · C7

T1 reads the shop's own PWA data directly. For an external link page, the seller selects the source and confirms authority to import. Start with one supported public source. Prefer a permitted structured feed or API. Fetch public page content only where permitted. Skip blocked, login-only or unsupported sources and offer pasted text, file, photo or manual entry.

T1's isolated fetcher restricts hosts, redirects, resolved addresses, page count, bytes, time and rate. Deny private, loopback and metadata endpoints on every hop. Never forward credentials or execute page scripts. T2's extractor treats fetched text as data and has no write or tool privileges.

Return source URL, source item key, fetch time, field evidence and unresolved values. Match by shop and source key. Show a private diff on reimport. Ask about conflicting prices, variants, stock and missing units. Never copy unapproved images or publish inferred facts. Seller confirmation applies only to the reviewed revision. No automatic resync of public fields.

## Telegram reads and handoff · C8

T2 verifies the Telegram update channel, deduplicates by bot and update ID, and resolves bot, chat and sender to a configured shop and role. Bind seller identity through authenticated setup. Reject privileged actions in shared chats. T3 calls T1's parameterised catalogue query port in process, backed by a read-only public projection. No HTTP round trip to the PWA, model-generated SQL, broad database credentials or cross-tenant joins. Private cart/order reads require buyer ownership. Writes use domain services.

| Current buyer intent | Permitted response |
|---|---|
| Browse, price, stock, buy, bargain, routine help | Answer or continue checkout in Telegram. Suppress social links, public-page promotions and human support offers. |
| Explicit social/profile request | Show only the requested verified channel or the shop's public PWA link page. |
| Explicit human support request | Show the configured support option. Ask separately before forwarding any identifying details. |
| Unclear, negated, quoted, or inferred from listing text | Continue normally or ask a neutral clarification. Never redirect automatically. |

T3 enforces this at tool invocation and final rendering, including buttons and model text. Bind permission to the buyer's current request, shop and destination. Use deterministic request matching or an explicit buyer choice after neutral clarification. A model-supplied intent flag is insufficient. Expire scoped callbacks and reject replay across chats. Showing a link alone is not a click. If activation is unobservable, report only link shown.

## Telegram commerce · C9

T1 exposes typed pricing, exception, cart, quote, order, stock and payment commands. T2 handles seller callbacks and receipt transport. T3 renders buyer actions from service results. Bind each authenticated Telegram confirmation to bot, actor, chat, action, exact revision and expiry. Use the same approval service as the PWA. Never accept a free-text claim as approval or payment.

1. Apply the best eligible tier without stacking. Keep floor private. Reject lowballs, counter first and escalate only eligible insistence. Enforce one pending request per buyer/product, cooldown, daily quota and expiry. Count successful notifications separately from requests.
2. Seller approves, rejects or counters. Bind an exception to buyer, product, quantity, price, policy version and expiry. This internal decision never opens a buyer-to-human channel.
3. Reprice the persisted cart. Issue an immutable expiring quote. On buyer confirmation revalidate versions, ownership, stock and exception. In one transaction consume the exception, reserve stock, create one pending order and record the outcome. Unknown stock cannot support a reservation.
4. Receipt submission enters review. Require seller verification or a clearly labelled trusted mock. Cancel or expire eligible unpaid orders with one stock restoration. Freeze review timeout and rejection rules before implementation. Never auto-expire paid orders.
