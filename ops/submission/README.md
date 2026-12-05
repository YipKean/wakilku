# One-computer submission

Start the stack from the [repository root](../../README.md). The launcher builds the storefront and business service, starts an isolated PostgreSQL container, and supervises the application processes. All submission listeners bind to IPv4 loopback. It reserves its own buyer and enquiry ports so the team's standalone 8787 and 8788 rehearsals can keep running.

| Address | Service and state |
| --- | --- |
| `127.0.0.1:4317` | React storefront and browser API. Public catalogue, seller workspace, guest ordering and seller inbox. |
| `127.0.0.1:18881` | Business API in the storefront process. Serves authenticated seller commands, published DTOs and approved photo bytes. |
| `127.0.0.1:18877/mcp` | Buyer MCP. Reads the published HTTP projection on each tool call. Product pages are at `/p/<product UUID>`. |
| `127.0.0.1:18878` | Enquiry receiver. Rechecks current terms before writing new receipts to `.local/submission/enquiries.sqlite`. |
| `127.0.0.1:18879` | Standalone seller chat and connected campaign editor. Per-tab chat drafts are in memory. The connected campaign store uses `.local/submission/campaigns.sqlite`. |
| `127.0.0.1:18880` | Authenticated Decision API. On the offline submission it returns a hold for requests that require provider screening. |
| `127.0.0.1:9099` | Firebase Auth Emulator, project `demo-wakilku`. Emulator management uses 4409 and 4509. |
| Docker-assigned loopback port | PostgreSQL 17, database `wakilku_storefront`, Compose project `wakilku_submission_20261205`. The named volume retains the catalogue and orders. |

To find the current database port, run the command below. The catalogue, membership, revision-bound approvals, submitted requests, audit records and outbox live in PostgreSQL. The buyer MCP receives the public HTTP address and never needs a database credential.

```sh
docker compose -p wakilku_submission_20261205 -f apps/local-storefront/compose.yaml port storefront-db 5432
```

## Walk the demo

1. Open the owner workspace. Use the local rehearsal code for a fully offline browser login. The alternate Google chooser uses a Google-hosted client script and a local Auth Emulator identity.
2. Review the private listing and explicitly publish it. For the illustrated fictional fixture, use the operator command in the root README. Its approval covers the bundled image and exact seeded terms. The buyer sees only the published revision.
3. Search for **matcha cookies in Puchong** through the buyer MCP connection. Select the listing, then ask for 12 cookies under RM50. Two boxes supply 20 cookies for RM56 before delivery.
4. Explicitly ask about pickup. A receipt appears under **Buyer enquiries**. The seller can mark that receipt handled. The local receiver acknowledges the inbox write.
5. On the public shop, choose the product and review two boxes with a fictional contact name and phone or email. Confirm the request. In the seller workspace, open the matching request to see the contact. The receipt records the status `requested`.
6. For a campaign, run `bash ops/submission/telegram.sh seller-session`. The command prints the location of a private, one-hour curl credential. Enter the token in the dedicated connected-catalogue credential field on the seller chat page. Load the published listing in Campaign, approve the revision and export text. Keep this credential out of chat messages.

## Telegram and hosted clients

`bash ops/submission/telegram.sh check` verifies the local pickup receiver without contacting Telegram. The optional workers use the running MCP, durable inbox and private buyer return-routing file. With dedicated bot credentials already exported, start each worker in its own terminal.

```sh
# Buyer terminal uses TELEGRAM_BUYER_BOT_TOKEN
bash ops/submission/telegram.sh buyer
# Seller terminal uses TELEGRAM_SELLER_BOT_TOKEN and TELEGRAM_SELLER_ID
bash ops/submission/telegram.sh seller
```

Use a single poller per bot. Telegram delivery requires the Telegram network. The buyer and seller handlers have a local simulated round-trip test. The seller’s /orders command reads the authenticated shop’s order requests for the last 24 hours from the same business API as the storefront. A separately configured committed-order reporting endpoint is also supported.

A local MCP client connects directly to 18877. Hosted ChatGPT needs a separately configured reachable HTTPS endpoint or secure tunnel. The submission launcher starts neither a tunnel nor a cloud connector. The existing [buyer installation guide](../../packages/buyer-agent/INSTALL.md) covers host configuration.

## Repeat the checks

```sh
bash ops/submission/check.sh
```

The suite uses disposable databases in the submission cluster, a separate Firebase emulator on 9199, both TypeScript builds, catalogue compatibility tests, real HTTP and MCP adapters, and offline language, import and schema checks. Python 3 and a local virtual environment are used for the schema validators. Set `WAKILKU_PYTHON` to an existing interpreter containing `jsonschema[format]` to reuse it.

The [browser checks](../../apps/local-storefront/README.md) exercise the seller and buyer screens. Run modifying browser rehearsals against an isolated fictional storefront. See the [release evidence](../../docs/submission/verification.md) for the exact tested scope.

## Stop and resume

Press Ctrl-C in the launch terminal or run `bash ops/submission/start.sh stop` from this checkout. The supervisor stops its web services and Auth Emulator. The PostgreSQL volume and SQLite files persist. To stop the database as well, run the following command.

```sh
docker compose -p wakilku_submission_20261205 -f apps/local-storefront/compose.yaml stop
```

Restart with `bash ops/submission/start.sh`. Runtime logs, campaign data, the pickup key and the last fictional rehearsal receipt live in the ignored `.local/submission/` directory. The storefront keeps its private operator code under `apps/local-storefront/.local/`. The local catalogue database uses the repository's loopback-only Docker trust configuration.
