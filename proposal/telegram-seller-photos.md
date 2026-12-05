# Telegram product photos for seller listings

**Implementation, 5 December 2026.** The seller bot supports private photo previews. Connected mode stages JPEGs in PostgreSQL through [the seller API](../packages/business/SELLER-HTTP.md) and sends the saved image back to Telegram for the final publication review. The [buyer server](../packages/buyer-agent/README.md#seller-approved-photos) retrieves approved bytes over HTTP, so the services do not need a shared directory. Offline snapshots can still use the approved-files directory.

The [integrated rehearsal](../packages/buyer-agent/integration/telegram-cover.mjs) uses simulated Telegram updates, real seller HTTP and PostgreSQL, and a separate buyer MCP process. It checks private visibility, the final preview after a bot restart, publication, restoration of a previous cover, replacement and withdrawal. Run it with `node --test packages/buyer-agent/integration/telegram-cover.mjs` after the business build, with `DATABASE_URL` set to a disposable local PostgreSQL instance. An actual photo sent by the configured Telegram seller is a separate rollout check.

Proposed on 5 December 2026. Start with one cover photo for one existing catalogue product. The seller sends it as a photo in their private WakilKu bot chat, sees it beside the listing terms, and confirms exactly what buyers will see. Listings without photos continue to work. This extends the seller bot and leaves PWA setup and buyer receipt handling unchanged.

## 1. Attach and review in Telegram · T2, Kean

- When the seller sends a photo, show the target item by name. If there is no item, ask them to start a draft and resend. If several items could match, offer the item names and wait for a choice bound to that draft revision. A stale choice must reopen the current draft. Never attach by price or list position alone.
- Accept one Telegram photo per message. An album or an image sent as a document gets a short prompt to resend one photo, with the draft unchanged. A caption is optional. For this release, tell the seller to send listing edits as a separate text message. A caption such as “RM10” or “Yes” cannot change a price or approve the draft. Photo attachment works with AI switched off.
- Preview the actual photo and show the full listing terms. Let the seller replace or remove their proposed cover without disturbing other items, prices, existing gallery media or the pending question. A change advances the draft revision and invalidates previous review buttons and replies. If the preview fails, offer a retry before enabling confirmation.
- Reuse the [seller's bound Reply or inline button](decisions/0005-seller-chat-review.md). In standalone demo mode, say explicitly that review is in memory and nothing was published. Connected mode must keep the separate catalogue confirmation.

## 2. Save the private image · T1, Yi Hong, with T2

- Agree a private upload operation before wiring callers. T2 verifies the configured seller, private chat and shop, resolves the selected item, and downloads one suitable rendition using Telegram [PhotoSize](https://core.telegram.org/bots/api#photosize) and [getFile](https://core.telegram.org/bots/api#getfile). Reject indirect or forwarded uploads. Keep the bot token, download URL, file IDs and image bytes out of buyer data, model calls and logs.
- T1 authenticates the seller and checks product ownership. Bound the download, decode and re-encode the image, discard metadata and stage the result privately. Use the buyer reader's existing limits of 8 MiB and 25 megapixels. Return a shop-owned asset UUID. Retrying the same bot update after a timeout or restart must recover the original result without creating another asset or draft edit. Expire unattached uploads.
- T2 carries the UUID through the existing seller draft and review flow. Keep the [catalogue v1](decisions/0008-catalogue-v1.md) media shape `{asset_id, type: "image"}`. Put the reviewed cover first and preserve unrelated media. Check the expected draft revision on save. If the product changed during upload, leave it untouched and ask the seller to review again. Do not claim a save until T1 acknowledges it.

## 3. Publish and show the photo · T1 and T3, zhi Heng

- Use the existing catalogue review and idempotent publish operation. Bind the preview to the same asset UUID, shop, product and revisions that T1 confirms. For an already-published product, follow the existing confirmed withdrawal and republication flow. Sending a replacement photo must never withdraw or change the public listing on its own. Creating a new catalogue product remains a separate dependency.
- T1 makes the approved bytes available to T3 after the publication commits. For the demo, use the [existing buyer photo reader](../packages/buyer-agent/README.md#seller-approved-photos) and its approved-files directory. Keep staging separate. T1 supplies a team-accessible handoff with product and asset UUIDs and a working read example. T3 reads it from its own environment. On delivery failure, retry the handoff and report the missing photo.
- T3 verifies that a fresh buyer search shows the uploaded photo, including on the picture card. Replacement must show the newly confirmed photo. Withdrawal must stop fresh reads of the listing and card. An already downloaded image cannot be recalled.

## Acceptance and rollout

| Check | Pass condition |
| --- | --- |
| Seller chat, fake Telegram transport | One photo previews against the chosen item. Two same-price items require a clear target. Captions, albums, stale selections and forwarded or wrong-sender updates cannot bypass review. Replacement, removal, cancellation and retry leave unrelated fields intact. |
| Private storage and catalogue, disposable PostgreSQL | A buyer or another shop cannot read or attach the staged image. Corrupt, oversized or interrupted uploads leave the previous cover intact. Duplicate delivery across restart yields one asset and one edit. An expired review, prior revision or replay cannot publish changed media. Existing catalogue v1 compatibility tests still pass. |
| Buyer regression | Before confirmation no buyer can retrieve the private photo. After confirmation the buyer can retrieve the actual uploaded image from a separate environment. Check replacement and withdrawal on the next read. The separate Telegram buyer receipt test still records review only and leaves payment unchanged. |
| Private bot rehearsal | Use a fictional listing and a recognisable test photo. Upload, preview, confirm, open the buyer card, then withdraw and check again. Record revision and asset IDs and distinguish live Telegram results from injected transport tests. |

T2 can build the chat flow against a fake uploader while T1 implements private storage. Join the two on an existing unpublished test product, then run the buyer check before enabling the feature on the configured demo bot. A private preview alone completes only the first step.
