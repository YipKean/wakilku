# WakilKu buyer plugin

Each search page shows up to three products in one inline PNG, or a numbered list on text-only clients. Reply with a name or number to open the product’s price, pack size and seller links. Type “more” to see the next matches. A quantity follow-up returns the whole-pack total before delivery.

## Run locally

Use Node.js 22.13+ on the 22.x line, or 23.4 and later. From the repository root:

```sh
cd packages/buyer-agent
npm ci
npm test
npm start
```

The server listens at `http://127.0.0.1:8787/mcp`. The default catalogue is [Yi Hong’s Ah Bakes SQLite sample](../../primitives/link-import/sample-db/README.md). Each lookup opens the database read-only and queries the published catalogue for the configured shop. A newly approved price or withdrawal takes effect on the next lookup.

## Try the demo

Run `npm run demo --prefix packages/buyer-agent` for the fictional bakery. Search for “matcha cookies in Puchong” for six matches in two pages. For a repeatable stand-alone copy of the shared demo database, run `node packages/buyer-agent/integration/seed-cookie-demo.mjs SOURCE.sqlite NEW.sqlite` against the portable Ah Bakes catalogue. Set WAKILKU_CATALOGUE_DB to the new file and WAKILKU_SHOP_ID to the demo shop UUID. For “12 matcha cookies under RM50”, the almond box supplies exactly 12 for RM32 before delivery. The recommendation compares whole-pack subtotals and published availability across all pages.


Ask a shopping question in English or Malay, using the item, location and budget you care about. WakilKu shows up to three published matches with a price, pack size and a useful difference. Numbers refer to the products displayed in that turn. When only one listing matches, it gets one place on the list.

| Buyer asks | What to expect |
|---|---|
| “Ada biskut bawah RM30 dekat Puchong?” | With the bundled database, one Matcha Cookies listing from Ah Bakes: RM28 per box of 10, made to order. The shortlist contains no outbound links. |
| “Pilih 1.” | Recheck the first item on the page and return its product link. |
| “Dua kotak?” (original Matcha Cookies) | RM56 before delivery. |
| “Can I collect them on Sunday?” | Answer from published shop terms. Missing pickup hours stay unconfirmed. |
| “Ask the seller bot about pickup for this item.” | If the seller bot is configured, submit the selected-product pickup inquiry. If no verified bot is configured, explain that the inquiry could not be sent. |

[Product fit](skills/wakilku-product-fit/SKILL.md) handles discovery and choice. [Lower price](skills/wakilku-lower-price/SKILL.md) compares the full pack cost with the buyer’s offer. Neither selecting a product nor adjusting quantity places an order.

## Tools

| Tool | What it does |
|---|---|
| `search_products` | Find up to three initial options by product, shop, availability, area and price per pack. Use quantity, quantity_unit and budget_sen for whole-pack comparisons across all matches. Use next_offset for a requested follow-up. |
| `get_product_details` | Recheck up to five products for comparison. |
| `select_product` | Recheck the displayed terms and return the product page. Release seller links in chat only on a separate request. |
| `contact_seller_bot` | Send a confirmed inquiry about availability, pack options or pickup to the selected shop’s configured bot. |
| `check_product_budget` | Calculate whole packs and the merchandise subtotal for a number of pieces or packs. Supports inclusive and strict budgets in integer sen. |
| `get_seller_profile` | Look up public shop, pickup and delivery details. Missing details stay unconfirmed. |
| `get_seller_contact` | Look up a configured demo destination after an explicit buyer request. The SQLite sample has no contact links. |

### Buyer consent in an MCP host

For a typed contact request, the host attaches `_meta["wakilku/buyer-turn"]` to the current `tools/call` with the buyer’s verbatim `text`, the selected `product_id` and its displayed `seen_terms_version`. Take these from the current conversation and the listing the buyer saw. Keep this metadata outside model-generated tool arguments and discard it after the turn. Supported requests include “Show shop links”, “Instagram kedai ni?” and “Ask the seller about pickup”. Other wording needs clarification.

If the host supports MCP Apps and cannot supply the buyer's current turn, the enquiry tool shows the selected product, shop and topic with a **Send enquiry** button. Tapping it sends a short-lived, scoped ID from widget-private metadata. The host must keep that metadata out of model context. Telegram uses the same consent checks for its stock, pickup and pack-size buttons. Link requests in chat require the buyer-turn metadata. A buyer can also open the selected public product page to see the seller's published links.

### One-computer submission

The integrated stack serves the buyer tools at `http://127.0.0.1:18877/mcp`. Point the local MCP client at that endpoint for the submission. The standalone marketplace registration uses port 8787.

After the seller publishes a demo item, run this from the repository root with its product UUID. The rehearsal searches, prices two whole packs, opens the listing and sends one fictional pickup enquiry to the configured local shop. A retry reuses the same request ID. The output includes the ID to look up in the seller inbox.

```sh
WAKILKU_DEMO_PRODUCT_ID=00000000-0000-4000-8000-000000000002 \
node packages/buyer-agent/integration/submission-journey.mjs
```

## Catalogue sources

| Setting | Source |
|---|---|
| Default | Bundled SQLite file, scoped to Ah Bakes. |
| `WAKILKU_CATALOGUE_DB` | Path to a SQLite database that implements the same public view. Use `WAKILKU_SHOP_ID` to choose the server’s shop scope. |
| `WAKILKU_CATALOGUE_FILE` | Seller-reviewed JSON export with `businesses` and `products` arrays in the team fixture format. This takes precedence over SQLite. Replace the file atomically on publication. |
| `WAKILKU_REHEARSAL=1` | Twelve fictional products when neither an export nor a database path is configured. `node rehearsal.mjs reset` and `node rehearsal.mjs withdraw` affect this rehearsal only. |

## Connect the presentation dot

The [installation guide](INSTALL.md) covers the local package, listing and icon. The cloud MCP connection needs a reachable HTTPS URL ending in `/mcp` or a Secure MCP Tunnel. For the fictional demo, choose **No authentication**. After a server update, refresh the connection’s tools. Try “Find matcha cookies in Puchong”, “more” and “I’ll take the second one”.

With the server using the presentation’s portable SQLite snapshot, run `npm run verify:demo --prefix packages/buyer-agent` from the repository root for a read-only rehearsal of search, image retrieval, whole-pack pricing and selected-shop links. Set `WAKILKU_MCP_URL` to test the presentation’s public MCP address. The command reports whether the chosen shop has a bot configured.

To connect a seller bot, set `WAKILKU_SELLER_BOT_URL` to its verified receiving endpoint and `WAKILKU_SELLER_BOT_BUSINESS_ID` to its shop UUID. The bot receives only the product, shop, displayed terms version, enquiry topic and request ID. Its response must acknowledge that same request, product and shop. The local receiver acknowledges the committed SQLite inbox entry. Reuse the original request ID after an unconfirmed delivery. [Receiver setup](../marketing/HANDOFF.md#ah-bakes-on-one-machine) · [Restart test](seller-enquiry-restart.test.mjs)

Search opens a read-only panel in app-capable clients. It acknowledges the host during initialization and displays a single PNG. Attachment-only clients receive the same image in chat. Its attachment metadata identifies the same PNG for clients with a file picker. Price and selection replies contain only text. Reading the named image rechecks the published terms.

For public product links, set `WAKILKU_PUBLIC_ORIGIN` to the HTTPS origin that serves this buyer server and route `/p/<product UUID>` there alongside `/mcp`. The page reads the same published catalogue on every visit and returns 404 after withdrawal. For a local rehearsal, connect directly to the loopback port. A remote connection without a configured public origin can still browse and select products.

After choosing a product, the buyer can explicitly ask the connected seller about availability, pack options or pickup. An acknowledgement records receipt in the shop inbox. The optional Telegram worker sends the seller the enquiry reference.

[ChatGPT MCP connections](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)
## Read from T1 PostgreSQL

For a local PostgreSQL rehearsal, start the disposable database and prepare a seller publication with the [T1 catalogue runbook](../business/README.md). Install and build T1 once from the repository root.

```sh
npm ci --prefix packages/business
npm run build --prefix packages/business
```

Start the buyer server with these settings. Set `DATABASE_URL` in its environment to a loopback PostgreSQL database named `wakilku_*`. Use a login with SELECT on the T1 views `published_businesses` and `published_catalogue`. The buyer server needs no table grants. Clear `WAKILKU_CATALOGUE_FILE` when selecting PostgreSQL.

```sh
WAKILKU_CATALOGUE_MODE=postgres \
WAKILKU_BUSINESS_ID=00000000-0000-4000-8000-000000000001 \
npm start --prefix packages/buyer-agent
```

Each tool call reads the configured shop through T1’s in-process catalogue port. A client-supplied business ID can only narrow results. Database and projection errors return a generic tool error. The server uses only seller links already present in the published projection and the existing simulated-contact allowlist.

To repeat the MCP integration test, point `DATABASE_URL` at the disposable T1 instance using its local administrator role and run `node --test packages/buyer-agent/integration/postgres.mjs`. The test creates and removes its own database and view-only login. It uses T1’s fictional identity and approval adapter, a real PostgreSQL instance and a local MCP SDK client.

## Read Yi Hong’s published HTTP catalogue

Choose `WAKILKU_CATALOGUE_MODE=http` for a shared, read-only seller handoff. Build T1’s pinned DTO validator first. From the repository root:

```sh
npm ci --prefix primitives/link-import
npm ci --prefix packages/business
npm run build --prefix packages/business
```

Set `WAKILKU_BUSINESS_ID` to the seller’s business UUID and `WAKILKU_CATALOGUE_URL` to its full public catalogue endpoint or canonical JSON export URL. For example, a local seller service can expose `http://127.0.0.1:8790/v1/public/businesses/00000000-0000-4000-8000-000000000001/catalogue`. For a shared deployment, supply the actual HTTPS address from the seller-service owner. Start the buyer server with `npm start --prefix packages/buyer-agent`.

Every tool call fetches the configured address and validates the returned shop and products against T1’s published DTO. The endpoint may return T1’s success envelope or the bare published snapshot. Each read has a five-second deadline and a 2 MiB decoded-body limit. The reader sends no credentials, follows no redirects and returns a tool error when the source fails.

If Yi Hong supplies a file, set `WAKILKU_CATALOGUE_MODE=export`, `WAKILKU_CATALOGUE_FILE` and the same `WAKILKU_BUSINESS_ID`. The server reopens and validates the file against the same published DTO on every request. Replace the file atomically when the seller sends a new snapshot. A snapshot reflects its export time.

The presentation dot uses [Yi Hong’s portable SQLite database](../../assets/catalogue-library/wakilku.sqlite). Its published Ah Bakes records come from the [seller-reviewed JSON handoff](../../output/buyer-handoff/ah-bakes-published.json). Both contain the same product IDs, pack sizes and media references. After building T1’s validator above, run this from the repository root to serve the same shop:

```sh
WAKILKU_CATALOGUE_DB="$PWD/assets/catalogue-library/wakilku.sqlite" \
WAKILKU_SHOP_ID=00000000-0000-4000-8000-000000000001 \
node packages/buyer-agent/server.mjs
```

To repeat the integration proof, point `DATABASE_URL` at a dedicated local PostgreSQL administrator connection to a `wakilku_` database and run `node --test packages/buyer-agent/integration/public-http.mjs`. It starts the real seller HTTP service and buyer MCP server on ephemeral loopback ports.

## Seller-approved photos

In HTTP catalogue mode the buyer fetches the first published image from the catalogue host. Each search and each read of the photo list or product card checks current visibility. If the cover is missing, unreadable or withdrawn, the buyer never serves a cached copy or a local substitute for that photo.

For a cross-machine handoff, T1 supplies the published HTTPS catalogue address and the business, product and asset UUIDs. On the buyer machine, use the same host for a read-only check. The response should be a JPEG after publication and HTTP 404 after withdrawal.

```sh
curl --fail --output cover.jpg "$PUBLIC_ORIGIN/v1/public/businesses/$BUSINESS_ID/products/$PRODUCT_ID/photos/$ASSET_ID"
```

In PostgreSQL catalogue mode, set `WAKILKU_PUBLIC_PHOTO_ORIGIN` to the trusted seller service's HTTPS origin to enable the same cover check. Loopback HTTP also works for a local rehearsal. Neither the card nor the buyer needs a seller credential.

For offline snapshots or PostgreSQL mode without a photo origin, set `WAKILKU_PUBLIC_ASSETS_DIR` on the buyer server to a directory of approved files. Name each file with the lowercase published asset UUID followed by `.jpg`, `.jpeg`, `.png` or `.webp`. The buyer checks media in catalogue order and displays the first available photo for each published listing. Keep this directory separate from private draft uploads.

The photo list uses resized images in catalogue order. The reader accepts regular files up to 8 MiB and 25 megapixels, skips symbolic links and drops image metadata. The fictional cookie listings use bundled demo images.
