# WakilKu seller demo

Use Node 24.7 or later from the repository root. The standalone chat needs no package installation. For the connected catalogue and full tests, follow the [T2 setup](../marketing/HANDOFF.md). Node may print an experimental SQLite warning.

```sh
node --env-file-if-exists=.env packages/seller-agent/server.mjs
```

Open [the local seller desk](http://127.0.0.1:4312). Use fictional data. The server listens on loopback. Each tab starts a separate in-memory session. Reloading starts over. Inactive sessions expire after about 30 minutes. Standalone chat has no seller login. Connected actions require a T1 session. Do not expose this server through a public tunnel.

## Try the conversation

Try **Oreo jadi dua puluh ringgit lima puluh sen** on a draft that already has Oreo. It sets the price to RM20.50. **Oreo tukar harga** asks for the new price and keeps Oreo selected through a recap. **Oreo RM20 untuk dua kotak** leaves the single-box price alone. The [language checks and results](language-stress-plan.md) cover Malay, English, Chinese and mixed replies.

Send **Matcha cookie, oreo cookie, banana cake** followed by **RM10, RM15, RM20** in the displayed order. You can also price one item at a time. When asked about Oreo, **RM15, and RM20 for banana cake** sets both prices together. Once all the portions are clear, check the full list and type **Yes** or use **Confirm exact listing**. Edits require a fresh review.

1. Choose **Add chicken prices** and send it. The RM10 portion should be unresolved. The whole chicken costs RM28.
2. For this rehearsal, answer **RM10 untuk 1 ketul**. Confirm the draft, then send **bukan RM28, RM18**. Check that only the whole-chicken price changes and that the new revision requires another confirmation.
3. Try **Edit details** to correct the name, price, selling unit or quantity per unit. Confirming records a review in memory. It cannot publish a listing.
4. Reset chat to try **Matcha cookies RM28 per box of 10**. The price applies to one box.

Try these short messages one at a time offline. Send **Add a macha cookie**, **RM10 for a jug, 300g**, **around 5 pieces**, **summary**, **Add Oreo cookie**, then **RM10 per jug, 300g**. Send **summary** again. Only macha should have an estimated count. A priced unit with a stated weight is sufficient for local review even when the count is unknown. A recap keeps the current item, pending question and review intact. Weight and estimated counts stay in the private chat draft.


**OpenAI assist** uses the server's `OPENAI_API_KEY`. Each online message is screened with the draft revision, displayed order, active item, pending field, question, language and last changed fields. A failed screen stops the turn. The bot handles clear replies locally. For other wording, `gpt-6-luna` can propose new options, ask a question or suggest several edits. Each edit must identify its product and quote the supporting clause. The server checks references and values before changing the private draft in one revision. The model has no tools or approval authority. Check the full draft for omissions and guessed details.

Try **Add Matcha cookie RM10 per box of 10, Oreo cookie RM15 per box of 8** followed by **Matcha naik ke RM12, Oreo jadi RM18**. Then try **yang kedua RM19**, **ringkasan**, and **Yang saya baru tukar tu, jadikan RM20**. Only Oreo should cost RM20. **Oreo RM18 ke?** asks about the current price. **Ya** changes the price, **No** or **Batal** keeps it. The next draft still needs its own review.

Positions refer to the current revision. Replacing the list manually clears the last edit. A price choice keeps the draft unchanged until the seller answers. The desk sends the question ID with each turn. Telegram rejects Replies to older draft messages and offers no review button during a price choice. A bare Yes in Telegram can answer a price question but cannot review the listing. Unrecognized amounts, ambiguous references and complex corrections may need a clearer reply. Try the full name and a price such as RM18.50.


**Voice notes** send up to 45 seconds of audio to `gpt-transcribe` with Malay, Mandarin and English hints, even when text chat is offline. Check the editable transcript before sending it. Use OpenAI assist for prices spoken in words. Chat and transcription can incur charges. The camera is a local preview only. There is no streaming voice, image analysis or recording archive.

## Multi-product test plan

Try **Add 牙菇餅 RM30** → **500 g** → **1** → **dont understand**. The assistant should explain what the customer takes home. Reply **one pack**, **一罐**, **satu pek** or **by weight**. A bare number leaves the item unchanged. **RM30 per 500 g** already gives a price by weight. No packaging or piece count is required for that draft.

Offline help uses English, Malay and Chinese examples. With OpenAI assist on, a recognized request for help on an unfinished item gets a question-only response from the model after screening. The server keeps the actual follow-up for the next answer and uses local wording if it cannot use the model's question. Help never approves a draft. Telegram shows brief follow-ups while collecting details and the full draft before confirmation. Use **/draft** for the full list anytime.

Start each scenario with an empty draft. Run the offline regressions with `node --test packages/seller-agent/conversation.test.mjs`. The live check uses more conversational wording for the batch, the tong and the named edit.

| Scenario | Seller turns | Expected result |
| --- | --- | --- |
| Two products together | Add Macha cookie RM10 per jug, 300g and Oreo cookie RM12 per tin of 8 | Two options. Macha has no stated count. Oreo has no stated weight. Both appear in the recap. |
| Three products in sequence | Add Macha cookie → RM10 for a jug, 300g → around 5 pieces → Add Oreo cookie → RM10 per tong, 450g → summary → Add Cocoa cookie → RM18 → a tin → 12 pieces | Three distinct containers. Only Macha has an estimated count. Only Cocoa has an exact count. Short answers stay with the current item. |
| Named correction | Confirm the three-item draft, then send Update Macha cookie to RM11 → recap | Only Macha changes. The seller must confirm again. |
| Ambiguous item or unit | After a complete batch, send RM15. With two RM10 items, try bukan RM10, RM20. When asked for a unit, send a jug or a tong or a tin. | Ask for clarification. Keep all values, the revision and any review unchanged. |
| Repeated price and recap | Send RM10 → Ten ringgit. → summary for the current RM10 product | No extra item, lost detail or new revision. |

The optional paid check below runs the first three scenarios against OpenAI using fictional data. It screens each turn and caps the run at 16 requests. It stops on failure. It does not start Telegram or publish anything.

```sh
node --env-file=.env packages/seller-agent/check-conversation.mjs --live
```

## Rehearse a catalogue change

The chat draft and the Ah Bakes import are separate. **Link import** starts with T1's fictional SQL seed in a private SQLite database in memory. No URL is fetched. Buyer prices come from T3 search over the published view.

1. Check that the buyer sees RM28 per box of 10 while the RM30 proposal remains private. Keep the current price, or edit the proposal and review it again.
2. Confirm RM30 to change the simulated buyer price. The approval is bound to the fictional seller, shop, action, product, change and revision. A challenge lasts five minutes. An identical retry cannot apply the change twice.
3. In **Campaign**, edit the copy and choose sample image references. Approve the current draft to download plain text. Price changes reset the campaign. No images are downloaded or posted.
4. Withdraw the sample listing. Buyer search and the campaign should both be empty. Restart the sample to repeat.

The file handoff test also exercises T3's `WAKILKU_CATALOGUE_FILE` reader with a temporary JSON export. The web demo does not update an external dot plugin or T1's database file.

## Private Telegram seller bot

For Ah Bakes pickup questions, use the [local Telegram pickup setup](../../apps/telegram/PICKUP.md). A reply to the question in the private seller chat returns to the originating buyer chat.

The web server never starts the bot. Use a dedicated demo bot from [BotFather](https://t.me/BotFather). Add `TELEGRAM_SELLER_BOT_TOKEN` and `TELEGRAM_SELLER_ID` to the ignored root `.env`. The seller ID is your personal numeric Telegram user ID. Do not use a username, bot ID or group ID.

Start it separately when ready.

```sh
node --env-file=.env apps/telegram/seller-bot.mjs --start
```

Only the configured seller’s private chat is accepted. Startup skips queued updates. Send `/start` after launching the process. Use a dedicated bot without a webhook or another poller. Stop it with Ctrl-C.

- Offline, try `Butter cookies`, then `RM28`, then `box of 10`. Tap **Confirm draft (local)** or use Telegram’s **Reply** on the latest complete draft and send **Yes**. A standalone **Yes** brings back the draft. Both review options expire after five minutes. Use `/draft` to get a fresh copy.
- To add a cover, send one image as a **photo** in that private chat. Choose the item if the draft lists several. Send price or description changes as separate text. A second photo replaces the proposal and `/removephoto` discards it. Albums, documents and forwarded photos cannot attach a cover. Photos work with AI off.
- Multiple items, weighted items and items without a catalogue match can still display a photo in the private chat draft. The preview says when the photo has not been saved to the catalogue. Restarting the bot clears that draft.
- In standalone mode the preview and review last only for this bot session. In [connected mode](../marketing/HANDOFF.md#connect-seller-chat-to-t1), confirm the local draft, then send `/publish`. If a new product’s photo is still private to the chat, resend it after the bot creates the catalogue draft and confirm the updated draft. The bot shows the saved cover and listing terms before offering **Publish this listing**. A published listing requires a separately confirmed withdrawal before replacement. Buyers can see the uploaded photo only after publication.
- `/online` enables paid OpenAI processing for seller messages, drafts and voice notes. Send a short Ogg voice note, check the transcript, then resend the intended text yourself. `/offline` disables OpenAI use.
- `/menu` or `/start` opens **View draft**, **View catalogue**, **Start fresh** and **AI settings**. Telegram’s command list is registered for the configured seller’s private chat. Opening the menu keeps the current item and question.
- To publish a new product, enter its name, price and pack size, then tap **Confirm draft (local)**. Send `/publish` to review the exact listing. A new name gets its own private catalogue record. Tap **Publish this listing** to make it visible in `/catalogue`. To update an existing listing, use its full name. A published listing requires a separate withdrawal confirmation first.
- In connected mode, Telegram’s slash-command picker includes `/publish` and `/withdraw`. Either opens a review. Only the final confirmation button applies the change.
- `/catalogue` reads the shop’s public listings. Prices, units and quantities come from the published catalogue. Use `/catalogue 2` for the next page. An empty shop and an unavailable connection have different messages.
- `/orders` shows how many buyer orders were placed in the past 24 hours and lists up to ten recent order IDs, MYR totals and placement times. Only the configured seller can query their shop. The current T1 catalogue has no order service. Until a seller order read is connected, the bot says that orders are unavailable. Enquiries and quotes never count as orders.
- `/reset` asks whether to clear the private chat draft. **Keep draft** cancels. **Clear draft** names the revision it cleared. Send `/draft` immediately afterward to see “No draft yet.” Earlier messages remain in Telegram history, and their review buttons expire. Clearing leaves the catalogue and AI mode alone. Restarting the process clears the in-memory draft and returns to offline mode.

For read-only catalogue browsing, set `WAKILKU_SELLER_SHOP_ID` to the shop’s UUID and point `WAKILKU_SELLER_ORIGIN` at the [running T1 service](../business/SELLER-HTTP.md) (default `http://127.0.0.1:8790`). Build the business package so its published-catalogue validator is available. Browsing does not need a seller session token or a product ID. The bot never substitutes a sample listing for a failed live read.

The bot and browser share conversation code but have separate drafts. Telegram carries the messages, audio and replies even when OpenAI is off. Use fictional data. The bot can reach the configured catalogue only in [connected mode](../marketing/HANDOFF.md#connect-seller-chat-to-t1). It has no access to the sample import, buyers or payment services.

## Checks

```sh
node --test packages/ai-core/server/*.test.mjs packages/ai-core/live/*.test.mjs packages/seller-agent/*.test.mjs packages/marketing/*.test.mjs apps/telegram/*.test.mjs packages/buyer-agent/discovery.test.mjs packages/buyer-agent/handoff.test.mjs
python3 primitives/link-import/sample-db/verify.py
python3 agamennon-codex/scripts/validate_contracts.py
```

The last command needs Python jsonschema with format checks. These tests use mock providers and fictional accounts. The [Live mock](../ai-core/live/README.md) covers interruption and fresh connections. The Telegram commerce mock uses injected handlers for seller callbacks, buyer receipts and delivery outcomes.

T1 provides authenticated writes for existing products, audit and the catalogue outbox. Creating new products, dispatching events, production commerce, realtime media and external posting still require shared integration.


Connected T1 catalogue review, campaign export, enquiry inbox and notification setup is documented in [the T2 handoff](../marketing/HANDOFF.md).


### Connecting the order command

T1 still needs to provide the authenticated seller order read. The Telegram consumer accepts a relative `WAKILKU_SELLER_ORDERS_PATH` under `/v1/seller/` on the existing loopback seller origin. It reads the current `WAKILKU_SELLER_SESSION_FILE` for each GET and checks the result against `WAKILKU_SELLER_SHOP_ID`. Leave the path unset until the service is available.

The proposed read takes UTC `from` (inclusive), `until` (exclusive) and `limit=10`. The service must resolve the seller and shop from the bearer session, count committed orders placed in the interval and return the newest rows first. The consumer expects the usual success envelope with `data.business_id`, the echoed bounds, `count` and `orders`. Each row carries only the shop UUID, order UUID, placement timestamp, currency and integer total in sen (`business_id`, `order_id`, `placed_at`, `currency`, `total_sen`). The [fictional adapter tests](../../apps/telegram/seller-orders.test.mjs) exercise this shape. No T1 endpoint or payment status is implied.
