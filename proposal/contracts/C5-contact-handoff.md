# C5 · Buyer contact, anonymous referrals and consented leads

**Proposed for T1 and T2 review · 5 December 2026 · T3 owns the buyer experience.** The [current dot demo](../decisions/0003-dot-demo.md) can show a simulated, published contact destination after an explicit request. It rereads the seller and product and requests fresh review if the displayed terms changed. Looking up or showing a link produces zero referrals and zero leads.

## Proposed operations

| Operation | Input and trusted context | Result |
|---|---|---|
| Prepare anonymous contact | Buyer requests a particular channel. T3 reads the current published shop, product, terms and approved destination. The channel adapter identifies the request context. | Return only the requested option. If terms changed, show them and ask for a fresh choice. For a host that can attest a buyer action, attach an expiring opaque action handle bound to this context, shop, product, channel, destination and terms revision. |
| Activate anonymous contact | An explicit buyer control sends the action handle through the trusted host adapter. Validate the binding, context, expiry, current visibility, terms and destination. | Record one anonymous referral and return the current approved destination. Where the host cannot distinguish a buyer activation from a link preview or model call, report only that the link was shown. |
| Share a lead | A signed-in buyer chooses the recipient shop, purpose and exact contact fields to share. Show those fields and values to the buyer. On confirmation, obtain T1’s scoped, revocable consent for this buyer, shop, purpose and reviewed values. The server derives the actor from the session. | In one transaction, verify active consent, persist T3’s lead with its consent reference, capture the retry result and queue a minimal `lead.created.v1` event. Lead creation can follow a separate buyer request without requiring an earlier referral. |
| Revoke consent | Authenticated buyer selects their consent. T1 verifies ownership and marks it revoked. | T3 blocks future seller access to the protected contact fields. Pending notifications must not disclose them. Return the current revocation state on retry. Information already seen by the seller cannot be recalled. |

T3’s anonymous referral record needs the shop ID, product ID, channel, activation time and a deduplication key. Keep buyer identity, raw messages and destination credentials out of the record. The action handle is scoped and short-lived. A channel change requires a fresh handle. It grants no permission to share identity, send a message or mark a sale.

Scope each lead request key to buyer, shop and operation. Check caller access before replay. An identical committed retry returns the same lead ID. A different reviewed payload using that key conflicts. For anonymous activation, concurrent uses of the same valid handle create at most one referral. Recheck current visibility before returning a destination on replay. A revoked consent must not regain access on any replay.

Use the [project event envelope](../../agamennon-codex/contracts/events.json). The proposed lead event carries an opaque lead ID for a seller-authorized lookup. Exclude names, contact details, chat text and consent evidence. T2 deduplicates seller notifications by event ID. A seller who follows the notification must still have access to that shop and the lead must still have active consent. Record delivery separately from lead creation. Neither outcome proves a sale.

## Review and acceptance

| Case | Expected evidence |
|---|---|
| Buy, bargain, quoted or negated contact request; link preview or background GET | No contact prompt from ordinary shopping, no referral on impression or preview, no lead, no seller notification. |
| Genuine activation, retry and concurrent duplicate | One referral record and no identity; the buyer gets only the channel they selected. |
| Wrong chat, shop or destination; expired handle; price or pack change; withdrawn listing | Deny the scoped action or request fresh review as appropriate. No wrong or stale destination and no new referral. |
| Anonymous activation followed by no consent | No lead and no identity disclosure. |
| Confirm selected fields; retry same request; alter fields on same key; fail transaction midway | One lead and one event on success, conflict on changed payload, no partial lead/event on failure. |
| Revoke before delivery, retry notification, or request contact fields as another shop or buyer | No protected fields disclosed after revocation. Duplicate/replayed events do not create leads or repeat the notification. |
| Activation, lead creation or notification delivery without independent purchase evidence | No order, payment or conversion recorded. |

**Yi Hong (T1)** reviews the trusted buyer context, transaction-aware consent check, revocation, audit/retention, table constraints and outbox contract. **Kean (T2)** reviews which hosts can attest explicit activation, action binding and expiry, and how seller delivery deduplicates retries. **zhi Heng (T3)** owns the review screens, minimal referral and lead projections, and consumer tests. Before enabling writes, the three owners need to agree the action lifetime, retention limits, supported host behaviour and consent field set against a shared contract revision. The existing [seed lead routes](../../agamennon-codex/contracts/openapi.json) and [data ownership map](../../agamennon-codex/docs/09-data-model.md) are inputs to that review.
