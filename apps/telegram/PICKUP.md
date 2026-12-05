# Ah Bakes pickup replies on Telegram

This local setup connects the published **Matcha Cookies, RM28 per box of 10** listing to Ah Bakes. The receiver, buyer worker and seller worker run on the same Mac. Each Telegram bot keeps its own token. The seller worker accepts only the configured seller’s private Telegram user ID.

## Start the local connection

From the repository root, run each command in its own terminal. The first command starts the inbox. If it is already running, use the check command below. The other two commands prompt privately for the respective bot credentials when needed.

```sh
apps/telegram/start-local.sh receiver
apps/telegram/start-local.sh buyer
apps/telegram/start-local.sh seller
```

Run `apps/telegram/start-local.sh check` to verify the catalogue item and the authenticated loopback inbox on port 8794. Use one poller per bot. On a fresh checkout, first install the locked dependencies in `primitives/link-import`, `packages/business` and `packages/buyer-agent` with `npm ci --prefix <directory>`, then run `npm run build --prefix packages/business`. Use Node 24.7 or later.

## Ask and answer

1. In the private chat with [@Wakilku_Buyer_Bot](https://t.me/Wakilku_Buyer_Bot), send `/browse` and choose **Matcha Cookies**.
2. Send `/pickup Can I collect on Sunday?`. Check the shop name and wording, then tap **Send pickup question**. The **Ask seller about pickup** button sends a standard question about pickup times and location.
3. Kean’s private seller chat shows the product and question. Kean uses Telegram’s **Reply** on that message and types his answer. He can send `/pickups` to retrieve unanswered questions.
4. The buyer bot posts the answer in the original buyer chat, replying to the original message when it is available. `/pickups` in the buyer chat retrieves its five most recent questions and answers.

Buyer chat IDs stay in the buyer worker’s SQLite file. Keep the private state directory in `apps/telegram/.local/ah-bakes/` across restarts. The service key is created once there. To use a different private directory or port, set `WAKILKU_LOCAL_DIR` or `WAKILKU_LOCAL_PORT` to the same values for all three processes. If Telegram accepts an answer but its acknowledgement is lost, the buyer can retrieve it with `/pickups`. Previously submitted enquiries without a saved return chat require a fresh question.

The private seller can send `/enquiries` to see recent receipts, topics and handling status for the configured shop. The next-page command loads ten more receipts. The owner workspace and bot read the same inbox when `WAKILKU_ENQUIRY_DB` points at its SQLite file.

## Use a running local catalogue

The three-command launcher above uses the bundled SQLite catalogue. To follow publications and withdrawals on a running PostgreSQL storefront, use its local public catalogue URL and the submission's buyer MCP service. Configure the following processes in their own terminals.

| Process | Command | Local configuration |
| --- | --- | --- |
| Enquiry receiver | `node packages/seller-agent/enquiries.mjs` | Set `WAKILKU_CATALOGUE_URL`, `WAKILKU_ENQUIRY_SHOP_ID`, `WAKILKU_ENQUIRY_DB`, `WAKILKU_ENQUIRY_PORT` and a private `WAKILKU_PICKUP_SECRET` of 32–128 base64url characters. Leave `WAKILKU_CATALOGUE_DB` unset. |
| Buyer Telegram worker | `node packages/buyer-agent/telegram/bot.mjs` | Set `WAKILKU_MCP_URL` to the local buyer MCP endpoint, `WAKILKU_PICKUP_ROUTE_DB` to its private return-routing file, `WAKILKU_PICKUP_URL` to the receiver’s `/telegram/pickup` endpoint, `WAKILKU_SELLER_BOT_BUSINESS_ID` to the shop UUID, and the receiver’s `WAKILKU_PICKUP_SECRET`. Set the buyer bot token. |
| Seller Telegram worker | `node apps/telegram/seller-bot.mjs --start` | Set `WAKILKU_PICKUP_INBOX` and `WAKILKU_ENQUIRY_DB` to the receiver’s inbox file. Use its `WAKILKU_ENQUIRY_SHOP_ID`, the seller bot token, and the verified private seller user ID. |

The owner workspace can share this inbox through `WAKILKU_ENQUIRY_DB`. The receiver must be ready before starting the workers. Only the optional Telegram workers need Telegram connectivity.

## Run the round-trip test

```sh
node --test packages/buyer-agent/telegram/pickup.test.mjs
```

This exercises both bots’ Telegram handlers, the published SQLite catalogue, the buyer MCP service, the local HTTP inbox, and persistent reply routing. Telegram transport and the two human participants are simulated. The test uses temporary state.
