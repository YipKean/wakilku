# T2 catalogue and enquiry handoff

## Ah Bakes on one machine

Run from the repository root with Node 24 and the locked dependencies.

```sh
npm ci --prefix primitives/link-import
npm ci --prefix packages/business
npm run build --prefix packages/business
npm ci --prefix packages/buyer-agent
```

Set these variables in both terminals. This shop ID belongs to the reviewed portable export. Rebuild the export after a price change or withdrawal.

```sh
export WAKILKU_CATALOGUE_DB="$PWD/assets/catalogue-library/wakilku.sqlite"
export WAKILKU_SHOP_ID=00000000-0000-4000-8000-000000000001
```

Start the receiver in the first terminal. Keep the same private inbox across restarts.

```sh
mkdir -p -m 700 "$HOME/.wakilku"
export WAKILKU_ENQUIRY_DB="$HOME/.wakilku/ah-bakes-inbox.sqlite"
export WAKILKU_ENQUIRY_SHOP_ID="$WAKILKU_SHOP_ID"
node packages/seller-agent/enquiries.mjs
```

Start the buyer in the second terminal.

```sh
unset WAKILKU_CATALOGUE_FILE
export WAKILKU_CATALOGUE_MODE=demo
export WAKILKU_SELLER_BOT_BUSINESS_ID="$WAKILKU_SHOP_ID"
export WAKILKU_SELLER_BOT_URL=http://127.0.0.1:8788/enquiries
npm start --prefix packages/buyer-agent
```

Choose Matcha Cookies and explicitly confirm an availability enquiry. To read it, start the owner workspace in another terminal from the repository root using the receiver’s inbox file.

```sh
WAKILKU_ENQUIRY_DB="$HOME/.wakilku/ah-bakes-inbox.sqlite" apps/local-storefront/start.sh
```

Sign in at `http://127.0.0.1:4317/owner` and open **Buyer enquiries**. Each entry shows the product, topic, arrival time and receipt reference. **Mark handled** saves the time against the signed-in seller’s shop. **Refresh** loads recent enquiries. The workspace defaults to `apps/local-storefront/.local/enquiries.sqlite` when the variable is unset. Use the same absolute path for the receiver and workspace.

An acknowledgement means the inbox saved the enquiry. No Telegram notification, seller reply, order or lead is created. An identical retry returns the saved identifiers even if the first acknowledgement was lost or the catalogue is offline. The [restart test](../buyer-agent/seller-enquiry-restart.test.mjs) kills the receiver process and reopens the same inbox before retrying. New requests recheck the listing and displayed terms. The local service trusts its caller. Keep it on loopback. T1 and T3 still need to verify the shop and agree how to authenticate calls before connecting separate machines.

## Connect seller chat to T1

Start the [local T1 service and seller session](../business/SELLER-HTTP.md#start-a-fresh-local-demo). Use the seeded shop and product below. The web chat manages the configured product. Telegram can also prepare a new product in the same shop.

```sh
export WAKILKU_SELLER_SHOP_ID=00000000-0000-4000-8000-000000000001
export WAKILKU_SELLER_PRODUCT_ID=00000000-0000-4000-8000-000000000002
export WAKILKU_SELLER_ORIGIN=http://127.0.0.1:8790
mkdir -p -m 700 "$HOME/.wakilku"
export WAKILKU_CAMPAIGN_DB="$HOME/.wakilku/campaigns.sqlite"
node --env-file-if-exists=.env packages/seller-agent/server.mjs
```

1. In Chat, confirm **Matcha cookies RM28 per box of 10** locally. Expand **Connected seller catalogue** and enter the 64-character seller token from the private T1 session file. Never paste a token into chat.
2. Choose **Review publication** to save the price, unit and quantity privately. Read the full listing, including the retained description, availability and media IDs. Choose **Publish this listing** only if everything matches. An existing public listing requires a separate withdrawal review and confirmation first.
3. Under Campaign, choose **Load published listing**. Each edit, approval and export checks seller access and rereads the current public listing. Link import remains a simulation.

For Telegram, set the same shop and product plus `WAKILKU_SELLER_SESSION_FILE` to the private curl file provisioned for the mapped seller. Start the [private bot](../seller-agent/README.md#private-telegram-seller-bot). Confirm the local draft, send `/publish` and press the button on the full catalogue review. Use `/withdraw` to review removal. Replying Yes cannot publish. Restart with a fresh session file after expiry. A lost confirmation response can be retried on the same card. If the card is gone, check the workspace before starting again.

Telegram checks the full product name in the connected shop. A single match opens that listing. A new name gets a separate private record when the seller requests publication. Duplicate names need a selection in the seller workspace. Multiple items, weights and estimated counts stay in chat.

To follow live changes in the buyer and receiver, replace the snapshot configuration in both terminals.

```sh
unset WAKILKU_CATALOGUE_DB WAKILKU_CATALOGUE_FILE
export WAKILKU_CATALOGUE_MODE=http
export WAKILKU_BUSINESS_ID="$WAKILKU_SHOP_ID"
export WAKILKU_CATALOGUE_URL="http://127.0.0.1:8790/v1/public/businesses/$WAKILKU_SHOP_ID/catalogue"
```

## Optional Telegram notifications

After verifying the shop and private recipient, the operator can run `node --env-file-if-exists=.env apps/telegram/enquiry-delivery.mjs --drain` with the inbox variables above, `TELEGRAM_SELLER_ID` and `TELEGRAM_SELLER_BOT_TOKEN`. This sends real messages containing only the enquiry reference. Each request is claimed immediately before sending. Check `enquiry_notifications` in the private inbox. A row still marked `claimed` has an unresolved outcome. Check the chat manually. The drain never resends it. A matching Telegram acknowledgement records `sent`.

## Committed catalogue events

T1 creates one handler per authorized shop and keeps it alive for subsequent deliveries.

```js
import { campaignEventHandler } from "./packages/marketing/catalogue-events.mjs";

const receive = campaignEventHandler(authorizedBusinessId, catalogue);
const result = await receive(row.event);
```

Pass a reader with T1's `readPublished(businessId)` method. Publication and withdrawal trigger a current read. Other shops and unsupported events return `ignore`. Retry rejected deliveries. Approval and export stay blocked for that product until a valid read succeeds. The private draft and `receive.getCampaign(productId)` belong only in the authenticated seller flow.

The default is in memory. Pass `{ storagePath }` as the third argument for a private SQLite store. Call `receive.close()` after pending deliveries finish. A fresh handler restores edits after rereading the same source revision and requires renewed approval. Stale writers cannot overwrite later edits. The handler learns of changes when T1 delivers an event. Campaigns use the existing demo price and quantity limits and mock image choices. Manual export does not post to a provider.

## Repeat the checks

```sh
node --test packages/seller-agent/enquiries.test.mjs packages/buyer-agent/seller-enquiry-restart.test.mjs packages/marketing/*.test.mjs
node --test packages/marketing/integration/committed.mjs
```

The second command needs a disposable local PostgreSQL administrator connection in `DATABASE_URL` with a database name starting with `wakilku_`. It creates and drops its own test database. It delivers committed events directly to discovery and campaigns, fails one read, retries, and replays publication after withdrawal. The buyer sends to the receiver over HTTP against the live public projection. T1 dispatcher registration and independent retries per consumer remain open.

## Other channel adapters

[Telegram commerce](../../apps/telegram/commerce.mjs) accepts updates only from a trusted poller. Inject a resolver returning the authenticated actor ID, role and shop ID. A confirmed callback prompt must include the provider message ID. Receipt references are review-only. Deduplication is local to the process. T1 commands must enforce replay, ownership and payment authority in their own transactions. The adapter is not mounted on the seller bot.

[Live](../ai-core/live/README.md) screens final text and cancels late seller work. Streaming media, production identity and ticket exchange are pending C4. Neither a displayed link nor an enquiry establishes a referral or consent. C5 writes remain disabled pending the [shared review](../../proposal/contracts/C5-contact-handoff.md).
