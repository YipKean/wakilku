# WakilKu buyer plugin

Ask WakilKu what a local seller has and whether it fits your budget. The presentation dot attaches the product picture alongside its answer. In hosts that support MCP Apps, buyers can change the quantity and budget on the card. Text-only clients receive the price and pack size in the conversation.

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

Ask a shopping question in English or Malay, using the item, location and budget you care about. WakilKu shows up to three published matches with a price, pack size and a useful difference. Numbers refer to the products displayed in that turn. When only one listing matches, it gets one place on the list.

| Buyer asks | What to expect |
|---|---|
| “Ada biskut bawah RM30 dekat Puchong?” | With the bundled database, one Matcha Cookies listing from Ah Bakes: RM28 per box of 10, made to order. The shortlist contains no outbound links. |
| “Pilih 1.” | Recheck that listing and its displayed terms. Show the current product and price. The buyer can then choose **Show shop links**. |
| “Dua kotak RM50 boleh?” | Two boxes of the same product give 20 cookies for RM56 before delivery, RM6 above budget. The catalogue does not list an approved bulk discount. |
| “Can I collect them on Sunday?” | Answer from published shop terms. Missing pickup hours stay unconfirmed. |
| “Ask the seller bot about pickup for this item.” | If the seller bot is configured, submit the selected-product pickup inquiry. A clearly labelled “ask the seller bot” choice confirms it. If no verified bot is configured, explain that the inquiry could not be sent. |

[Product fit](skills/wakilku-product-fit/SKILL.md) handles discovery and choice. [Lower price](skills/wakilku-lower-price/SKILL.md) compares the full pack cost with the buyer’s offer. Neither selecting a product nor adjusting quantity places an order.

## Tools

| Tool | What it does |
|---|---|
| `search_products` | Find up to three initial options by product, shop, availability, area and price per pack. Use `next_offset` for more. |
| `get_product_details` | Recheck up to five products for comparison. |
| `select_product` | Verify the chosen listing and its displayed terms. Return shop links only for a separate, explicit shop-links request. |
| `contact_seller_bot` | Send a confirmed inquiry about availability, pack options or pickup to the selected shop’s configured bot. |
| `check_product_budget` | Calculate whole packs and the merchandise subtotal for a number of pieces or packs. Supports inclusive and strict budgets in integer sen. |
| `get_seller_profile` | Look up public shop, pickup and delivery details. Missing details stay unconfirmed. |
| `get_seller_contact` | Look up a configured demo destination after an explicit buyer request. The SQLite sample has no contact links. |

### Buyer consent in an MCP host

For a typed contact request, the host attaches `_meta["wakilku/buyer-turn"]` to the current `tools/call` with the buyer’s verbatim `text`, the selected `product_id` and its displayed `seen_terms_version`. Take these from the current conversation and the listing the buyer saw. Keep this metadata outside model-generated tool arguments and discard it after the turn. Supported requests include “Show shop links”, “Instagram kedai ni?” and “Ask the seller about pickup”. Other wording needs clarification.

Hosts that cannot supply the current turn can use the embedded card. Its **Show shop links** and **Ask seller bot about availability** buttons use short-lived IDs from widget-private result metadata. The host must keep this metadata out of model context. Choosing a product alone shows its current terms.

## Catalogue sources

| Setting | Source |
|---|---|
| Default | Bundled SQLite file, scoped to Ah Bakes. |
| `WAKILKU_CATALOGUE_DB` | Path to a SQLite database that implements the same public view. Use `WAKILKU_SHOP_ID` to choose the server’s shop scope. |
| `WAKILKU_CATALOGUE_FILE` | Seller-reviewed JSON export with `businesses` and `products` arrays in the team fixture format. This takes precedence over SQLite. Replace the file atomically on publication. |
| `WAKILKU_REHEARSAL=1` | Seven fictional products when neither an export nor a database path is configured. `node rehearsal.mjs reset` and `node rehearsal.mjs withdraw` affect this rehearsal only. |

## Connect the presentation dot

The [installation guide](INSTALL.md) covers the local package, listing and icon. The cloud MCP connection needs a reachable HTTPS URL ending in `/mcp` or a Secure MCP Tunnel. For the fictional demo, choose **No authentication**. After a server update, refresh the connection’s tools. Tag WakilKu Demo in the dot and ask “Can I get 12 matcha cookies for RM50?” Check that the reply shows both the subtotal and the product picture.

With the server using the presentation’s portable SQLite snapshot, run `npm run verify:demo --prefix packages/buyer-agent` from the repository root for a read-only rehearsal of search, image retrieval, whole-pack pricing and selected-shop links. Set `WAKILKU_MCP_URL` to test the presentation’s public MCP address. The command reports whether the chosen shop has a bot configured.

To connect a seller bot, set `WAKILKU_SELLER_BOT_URL` to its verified receiving endpoint and `WAKILKU_SELLER_BOT_BUSINESS_ID` to its shop UUID. The bot receives only the product, shop, displayed terms version, enquiry topic and request ID. Its response must acknowledge that same request, product and shop. The local receiver acknowledges the committed SQLite inbox entry. Reuse the original request ID after an unconfirmed delivery. [Receiver setup](../marketing/HANDOFF.md#ah-bakes-on-one-machine) · [Restart test](seller-enquiry-restart.test.mjs)

Search, details and budget results include an image and a named MCP file, `product-card.jpg`. The host can attach that file directly to a message. Reading it rechecks the listing, price and original image. If the dot sends only the subtotal, “Attach the original WakilKu picture card here” requests the image in the same conversation.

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

In HTTP catalogue mode the buyer fetches the first published image from the catalogue host. Each search and each read of `product-card.jpg` checks current visibility. If the cover is missing, unreadable or withdrawn, the buyer never serves a cached copy or a local substitute for that photo.

For a cross-machine handoff, T1 supplies the published HTTPS catalogue address and the business, product and asset UUIDs. On the buyer machine, use the same host for a read-only check. The response should be a JPEG after publication and HTTP 404 after withdrawal.

```sh
curl --fail --output cover.jpg "$PUBLIC_ORIGIN/v1/public/businesses/$BUSINESS_ID/products/$PRODUCT_ID/photos/$ASSET_ID"
```

In PostgreSQL catalogue mode, set `WAKILKU_PUBLIC_PHOTO_ORIGIN` to the trusted seller service's HTTPS origin to enable the same cover check. Loopback HTTP also works for a local rehearsal. Neither the card nor the buyer needs a seller credential.

For offline snapshots or PostgreSQL mode without a photo origin, set `WAKILKU_PUBLIC_ASSETS_DIR` on the buyer server to a directory of approved files. Name each file with the lowercase published asset UUID followed by `.jpg`, `.jpeg`, `.png` or `.webp`. The buyer checks media in catalogue order and displays the first available photo for each published listing. Keep this directory separate from private draft uploads.

The inline card and its JPEG preview use the same resized photo. A missing or unreadable file shows WakilKu branding. The reader accepts regular files up to 8 MiB and 25 megapixels, skips symbolic links and drops image metadata. The JPEG preview follows the order of the search results. Without an asset directory, Ah Bakes’ reviewed matcha listing uses its labelled demo illustration. Other listings use the WakilKu logo.
