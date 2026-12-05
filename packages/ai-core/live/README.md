# T2.0 Live text mock

T1 onboarding, T2 seller and T3 buyer can use the same browser-safe client. Create a separate in-process gateway for each connection. Without a bridge, each role returns a fixed reply. With a bridge, bind one private handler per authenticated context.

Run this example from this directory with Node 24 using `node --input-type=module` on standard input.

```js
import { LiveMockClient } from "./client.mts";
import { createMockGateway } from "../../../apps/live-gateway/mock.mts";

const sessionId = crypto.randomUUID();
const ticket = "synthetic-ticket";
const gateway = createMockGateway({ sessionId, ticket, role: "buyer" });
const client = new LiveMockClient(sessionId, ticket, gateway);
await client.authenticate();
const [reply] = await client.sendText("Ada matcha cookies?");
console.log(reply.payload.text);
await client.interrupt(reply.payload.turn_id);
await client.close();
```

Await each call. Each sender counts from zero. Rejected input leaves the sequence unchanged. The mock accepts nonblank text up to 4,000 UTF-16 code units and returns one frame per request. Interrupt only accepts the current turn ID returned by this session; repeated or stale IDs are rejected. `disconnect()` locally cancels pending output, and a reconnect uses a new client, session ID and ticket without replaying input. Errors reject the promise.

Tickets are fictional and single-use within one gateway instance. There is no HTTP or WSS connection, identity check, ticket expiry, media capture, provider integration or server-side streaming cancellation. A late frame is discarded by its disconnected client. The [seed schema](../../../agamennon-codex/contracts/schemas/live-message.schema.json) requires audio format fields on `session.ready` even though the only advertised modality is text. Do not mount the mock as a service.

Use [sellerTranscriptHandler](../../../apps/live-gateway/seller.mjs) with a private conversation for the seller role. It checks cancellation after asynchronous provider work and cannot confirm a draft by voice. The mock gateway can take an optional trusted `MockBridge`: a role-keyed final-transcript handler plus `screenFinalText`. Its role comes from server-created session configuration, never a frame. Only `continue_untrusted` reaches a handler; denial, screening failure or handler failure returns generic text. Interrupts abort the handler signal and suppress late output; injected handlers must honor that signal to cancel their work. A host may pass a fake provider's final transcript through `sendText`; audio frames, media limits, ticket HTTP exchange, authenticated identity, and real provider cancellation remain unavailable because C4 has not frozen those interfaces. Reconnecting creates a new client and does not submit the old transcript again.

From the repo root, run `node --test packages/ai-core/live/client.test.mjs`.

## Interfaces for T1, T2 and T3 to review

These proposals follow the [lane protocols](../../../proposal/PROTOCOLS.md). T1 coordinates the shared schemas. The [seller demo](../../seller-agent/README.md) simulates scoped search and approvals. Production tools stay disabled until their inputs, outputs and permissions are reviewed.

- **C2 · Drafts and publication.** Extend T1’s `create_product_draft` input to preserve `{name: "Matcha Cookies", price_minor: 2800, currency: "MYR", unit: "box", quantity_per_unit: 10}`. The seed rejects the last two fields. Ask for missing units and leave unknown stock unresolved. T1 checks asset ownership and returns a private draft and revision. Publication requires authenticated seller confirmation through the approval port below.
- **C4 · Live.** T1 supplies authenticated or constrained guest identity. T2 binds a single-use ticket to identity, session, role, shop, origin, modalities and expiry. The client sends it in `session.authenticate`. Reject mismatches and replay. Agree on HTTP bodies, expiry and media limits before enabling WSS.
- **C6 · Campaigns.** T2 deduplicates `product.published.v1` by consumer and event ID. Create one private campaign per current published revision. Invalidate work on withdrawal or source changes. Bind approval to campaign revision, content digest, channels and schedule. Report manual export separately from posting. Reconcile uncertain provider outcomes before retrying.
- **C7 · Imports.** T1 checks source permissions and fetch limits. T2 screens bounded source text and extracts candidates without tools or write access. Return source URL, item key, fetch time, field evidence and unresolved values. T1 shows a private diff for seller review on reimport.
- **C8 · Telegram and tools.** T2 verifies updates, deduplicates by bot and update ID, and resolves shop and role from the bot, chat and sender. Deny privileged actions in shared chats. One T2 runner checks server-derived roles against the reviewed tool metadata. T3 supplies buyer handlers using T1’s public catalogue query. T3 checks for an explicit contact request at invocation and rendering. Sharing identity requires separate consent.
- **C9 · Commerce.** T1 owns pricing, exceptions, carts, quotes, stock, orders and payments. T2 binds seller callbacks to bot and chat as well as the approval below. A receipt enters review. T3 renders committed outcomes. Unknown stock cannot support a reservation.

## Proposed approval port

T2 supplies `issue(tx, binding)` and `consume(tx, challenge, binding)`. Bind the actor, shop, action, resource, expected revision, exact reviewed changes and expiry. Issuing a challenge does not confirm it.

On authenticated confirmation, authorize access and serialize retries by actor, shop, operation and idempotency key. Return the saved outcome for an identical completed request. Reject changed payloads with 409. For new requests, reject stale revisions, expired or consumed challenges and binding mismatches. Consume the challenge in the caller’s transaction with the domain write, audit, retry result and outbox entry. Rollback must leave the challenge usable.
