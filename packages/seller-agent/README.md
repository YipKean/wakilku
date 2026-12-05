# WakilKu seller demo

Use Node 24.7 or later from the repository root. There are no packages to install. Node may print an experimental SQLite warning.

```sh
node --env-file-if-exists=.env packages/seller-agent/server.mjs
```

Open [the local seller desk](http://127.0.0.1:4312). Use fictional data. The server listens on loopback. Each tab starts a separate in-memory session. Reloading starts over. Inactive sessions expire after about 30 minutes. No seller account is authenticated. Do not expose this server through a public tunnel.

## Try the conversation

Send **Matcha cookie, oreo cookie, banana cake** followed by **RM10, RM15, RM20** in the displayed order. You can also price one item at a time. When asked about Oreo, **RM15, and RM20 for banana cake** sets both prices together. Once all the portions are clear, check the full list and type **Yes** or use **Confirm exact listing**. Edits require a fresh review.

1. Choose **Add chicken prices** and send it. The RM10 portion should be unresolved. The whole chicken costs RM28.
2. For this rehearsal, answer **RM10 untuk 1 ketul**. Confirm the draft, then send **bukan RM28, RM18**. Check that only the whole-chicken price changes and that the new revision requires another confirmation.
3. Try **Edit details** to correct the name, price, selling unit or quantity per unit. Confirming records a review in memory. It cannot publish a listing.
4. Reset chat to try **Matcha cookies RM28 per box of 10**. The price applies to one box.

Try these short messages one at a time offline. Send **Add a macha cookie**, **RM10 for a jug, 300g**, **around 5 pieces**, **summary**, **Add Oreo cookie**, then **RM10 per jug, 300g**. Send **summary** again. Only macha should have an estimated count. A priced unit with a stated weight is sufficient for local review even when the count is unknown. A recap keeps the current item, pending question and review intact. Weight and estimated counts stay in the private chat draft.

**OpenAI assist** uses the server's `OPENAI_API_KEY`. Each online turn checks the latest message, draft, current item and pending question for recognizable private details before sending them to Decisions. A privacy hold asks the seller to remove the details. An uncertain score asks for rephrasing, a high score blocks the turn, and an outage offers a retry or offline mode. Known short replies are handled locally after screening. For other messages, `gpt-6-luna` can propose new options or changes to a single item. The server builds recaps from the draft. The model has no tools. Check every option for omitted corrections, guessed units or a price assigned to the wrong item.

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

The web server never starts the bot. Use a dedicated demo bot from [BotFather](https://t.me/BotFather). Add `TELEGRAM_SELLER_BOT_TOKEN` and `TELEGRAM_SELLER_ID` to the ignored root `.env`. The seller ID is your personal numeric Telegram user ID. Do not use a username, bot ID or group ID.

Start it separately when ready.

```sh
node --env-file=.env apps/telegram/seller-bot.mjs --start
```

Only the configured seller’s private chat is accepted. Startup skips queued updates. Send `/start` after launching the process. Use a dedicated bot without a webhook or another poller. Stop it with Ctrl-C.

- Offline, try `Butter cookies`, then `RM28`, then `box of 10`. Tap **Confirm draft (local)** or use Telegram’s **Reply** on the latest complete draft and send **Yes**. A standalone **Yes** brings back the draft. Both review options expire after five minutes. Use `/draft` to get a fresh copy.
- `/online` enables paid OpenAI processing for seller messages, drafts and voice notes. Send a short Ogg voice note, check the transcript, then resend the intended text yourself. `/offline` disables OpenAI use.
- `/reset` clears the bot’s draft. Restarting the process also clears it and returns to offline mode.

The bot and browser share conversation code but have separate drafts. Telegram carries the messages, audio and replies even when OpenAI is off. Use fictional data. The bot has no access to the sample import, the catalogue, buyers or payment services.

## Checks

```sh
node --test packages/ai-core/server/*.test.mjs packages/ai-core/live/*.test.mjs packages/seller-agent/*.test.mjs packages/marketing/*.test.mjs apps/telegram/*.test.mjs packages/buyer-agent/discovery.test.mjs packages/buyer-agent/handoff.test.mjs
python3 primitives/link-import/sample-db/verify.py
python3 agamennon-codex/scripts/validate_contracts.py
```

The last command needs Python jsonschema with format checks. These tests use mock providers and fictional accounts. The [Live mock](../ai-core/live/README.md) covers interruption and fresh connections. The Telegram commerce mock uses injected handlers for seller callbacks, buyer receipts and delivery outcomes.

T1 still needs to supply authenticated catalogue writes, agreed draft and transaction contracts, audit and outbox. T2's simulated approvals, role checks and campaigns have no authority outside the demo. Production Telegram commerce, realtime media and external posting remain unwired.
