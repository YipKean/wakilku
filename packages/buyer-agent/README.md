# WakilKu buyer plugin

A buyer can browse a seller’s catalogue, filter by budget and availability, compare pack sizes, check fulfilment terms and request a simulated contact link through ChatGPT dot. The plugin reads local catalogue records on each call. The same Streamable HTTP endpoint serves other MCP clients.

## Run locally

Use Node.js 22 or later. From the repository root, enter the plugin directory and start the server.

```sh
cd packages/buyer-agent
npm ci
npm test
npm start
```

The server listens at `http://127.0.0.1:8787/mcp`. Each successful invocation prints the tool name in the terminal. Keep this terminal open during the demo.

For a branded local desktop installation, use the [repository marketplace instructions](INSTALL.md).

## Connect the presentation dot

1. Make the running endpoint reachable from the presentation workspace. A Secure MCP Tunnel can route to the local endpoint. With an existing ngrok account and CLI, an alternative is `ngrok http 8787`. Use the assigned HTTPS URL with `/mcp` appended.
2. In the presentation account on ChatGPT web, open **Plugins → + → Add custom MCP server**. Name it **WakilKu**. Choose the tunnel, or enter the HTTPS URL. Select **No authentication** for this fictional, public-read demo. Review the connection and select **Create as a plugin**. The workspace needs permission to create plugins with MCPs.
3. Inspect the four discovered tools, then open the dot that will give the demonstration. Ask it to use WakilKu. Watch for the matching tool name in the server terminal. Verify this in the presentation workspace before going on stage.

[Connect a custom MCP server](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) · [Dot plugin permissions](https://help.openai.com/en/articles/20001529-dots-privacy-security-and-safety-faqs)

## Rehearse

Run the commands below from a second terminal in this directory.

| Step | Action | What to verify |
|---|---|---|
| 1 | Run `node rehearsal.mjs reset`. Ask “Use WakilKu. Cari biskut dekat Puchong bawah RM30.” | The terminal logs `search_products`. Dot returns Ah Bakes Matcha Cookies, RM28 per box of 10, made to order. The result has no contact link. |
| 2 | Ask “Instagram kedai ni?” | `get_seller_contact` returns a labelled, simulated Instagram destination on example.com. No message is sent. |
| 3 | Ask “Nak cakap dengan manusia.” | The tool returns the separate simulated support destination. |
| 4 | Run `node rehearsal.mjs withdraw`. In a fresh conversation, repeat step 1 and ask dot to use WakilKu. | A new tool call returns an empty list. The withdrawn product ID also stops working for contact lookups. |
| 5 | Run `node rehearsal.mjs reset`. | A fresh search finds the cookies again. |

The rehearsal commands replace only this package’s ignored `.demo/catalogue.json`. With no rehearsal file, the adapter reads the team's canonical fictional fixtures and adds one simulated Instagram destination. No tool writes buyer records. No buyer identity, referral, checkout or payment is captured.

## Product cards

Search and product-detail results include a ChatGPT-compatible card resource. A card shows the current price, pack size, availability, shop and service area. The fictional Matcha Cookies fixture has a labelled demo illustration. Seller exports use the catalogue fields alone. Other MCP clients can read the same results as structured data or text. Refresh the registered tools in ChatGPT after updating the server, then try “Use WakilKu to show product cards for biskut near Puchong under RM30.”

## Tool contract

- `search_products(query, area?, max_price_sen?)` accepts product or shop keywords, an optional service area and an inclusive unit-price ceiling. “biskut” matches “cookies”. Results include product and business IDs, price in sen, currency, unit, pack size and availability. Both the shop and product must be published.
- `get_seller_contact(product_id, channel, buyer_request)` takes a product ID from search, either `instagram` or `human_support`, and the latest buyer message verbatim. The demo recognizes a small set of explicit Malay and English requests. Unrecognized wording returns `clarification_needed`. This check relies on caller-supplied text and cannot authenticate user intent. Destinations are limited to the two fictional fixture URLs. Sharing identities or contacting a real seller would require a user-bound confirmation flow.

For another client, configure a Streamable HTTP server at the same reachable `/mcp` URL. The SDK client in `plugin.test.mjs` exercises discovery and invocation over HTTP. Server-to-server clients normally omit Origin. If a trusted browser-based test client supplies it, set `MCP_ALLOWED_ORIGIN` to its exact origin. Set `HOST` and `PORT` if deploying the demo behind an HTTPS service.

## Yi Hong’s onboarding handoff

Set `WAKILKU_CATALOGUE_FILE` to an absolute path to the seller-reviewed JSON export when starting the server. Each request reopens it. The top-level object contains `businesses` and `products` arrays of records in the repository’s fixture format. For this adapter only, a published business may also include optional public strings `delivery_terms`, `pickup_terms` and `opening_hours`. Missing terms return null. The exporter should replace the complete file atomically on publication or withdrawal. An unreadable configured file produces a tool error. Rehearsal reset and withdraw only change the built-in demo. The handoff file format is a proposed adapter until T1 confirms it.

Ask “What can I buy from Ah Bakes below RM30 that is in stock?”, then “Compare the two cheapest by price and pack size”, then “Can I pick these up on Sunday?”. Search accepts optional business ID, availability and page offset. The detail tool reads up to five current products at once. With the rehearsal records the two cheapest in-stock choices are Cinnamon Rolls at RM22 per box of four and Dark Chocolate Brownies at RM24 per box of six. The profile tool returns only published shop information and explicitly missing terms. The built-in rehearsal has seven fictional products.

The portable plugin manifest uses the repo’s 128px and 512px icons. Its bundled `mcp.json` targets localhost for desktop clients. Use the HTTPS/tunnel connection above for dot. If registering manually in the presentation workspace, use `assets/icon-512.png` when the installer offers a logo field. The MCP handshake also includes the icon.

The next integration is replacing the file handoff with T1’s current published-catalogue query. The live dot account, external-agent integrations and production catalogue each need their own rehearsal.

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
