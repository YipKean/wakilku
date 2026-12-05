# Run the local storefront

Use Node 24 and Docker Compose. From this checkout run:

```sh
bash apps/local-storefront/start.sh
```

For side-by-side review with the normal app and its emulator already running, use `bash apps/local-storefront/start.sh --candidate`. The candidate uses port 4318, its own build directory and session cookie, and the same dedicated PostgreSQL rehearsal catalogue. Changes a reviewer confirms are visible on both ports.

Set `WAKILKU_STOREFRONT_PORT` to choose a browser port. The business API takes an available loopback port by default. Set `WAKILKU_SELLER_API_PORT` when another local service needs its address. For example, port 18881 serves `http://127.0.0.1:18881/v1/public/businesses/00000000-0000-4000-8000-000000000001/catalogue`. Seller routes still require a seller session.

Open http://127.0.0.1:4317/owner and choose **Sign in with Google**. Select **Ah Bakes Seller** on the Firebase Auth Emulator screen. The seeded account uses a fictional email address and requires no password. **View public shop** opens the buyer view. **Sign out** revokes the seller session. The owner session lasts up to one hour.

Open **Buyer enquiries** to read a receipt and mark it handled. To connect an existing receiver, set `WAKILKU_ENQUIRY_DB` to its absolute SQLite path before starting the storefront. See the [receiver setup](../../packages/marketing/HANDOFF.md#ah-bakes-on-one-machine).

The startup command launches the Google provider emulator at 127.0.0.1:9099 for project `demo-wakilku`. Its account chooser uses the Google iframe client script. Authentication runs locally. Lavaa observation reads also require an active mapped seller session. The browser holds a separate HttpOnly cookie. Firebase and dataset bearer credentials are not stored in browser storage.

For the alternate operator-code rehearsal, start with `WAKILKU_OPERATOR_REHEARSAL=yes bash apps/local-storefront/start.sh`, open **Local rehearsal code**, and use the generated `apps/local-storefront/.local/owner-code`.

The seller selects the saved source explicitly. Other URLs use manual entry. The public shop displays the approved Ah Bakes illustration from the walkthrough design.

The startup script builds the existing business service and React components, starts the dedicated Compose project `wakilku_local_storefront`, migrates its `wakilku_storefront` database and seeds a fictional Ah Bakes shop. Repeated startup preserves edits and publication state. Ctrl-C stops the app. To also stop its database while retaining data, run:

```sh
docker compose -p wakilku_local_storefront -f apps/local-storefront/compose.yaml stop
```

Start the local Decision API and give the storefront server the same `WAKILKU_DECISION_EXTERNAL_TOKEN`. Choose **Use the Ah Bakes link**, then **Create draft from link** to screen the saved snapshot. A cleared import updates name, price and unit in the private draft. Check the retained pack size, media and availability. If screening stops the import, choose **Open current draft** to enter the details manually. [Import setup](../../primitives/link-import/README.md)

Change the name, description or price in RM in the owner view and choose **Save private draft**. Review the publication card and confirm. Reload the buyer view to see the published product. Review withdrawal and confirm it to remove the product from the public catalogue. An expired or stale review requires a fresh review. For conflicting edits, reload the workspace to obtain the current draft.

In the owner workspace, **Store directory** opens private, read-only observations from PostgreSQL. Search by store name or locality and choose a store for its source date, original page, listed prices and units. The BFF checks the active seller session and supplies a separate observation grant. Listing changes apply only to the active Ah Bakes shop.

The browser uses same-origin JSON endpoints. The Node server verifies the owner cookie and mutation origin before forwarding requests. It keeps per-login upstream tokens in server memory. The public read forwards no bearer and uses the business service's published projection. The database and both HTTP listeners bind to loopback. The operator maps one emulator UID to the seeded shop membership. The isolated database uses local trust authentication.

**Improve storefront** uses the current public profile and published products to suggest missing details. **Edit shop links** opens a separate private draft. Select a channel, enter a title and an HTTPS destination, then save. Review the ordered list and location setting before confirming what buyers will see. Maps, bookings and other labeled destinations use the catalogue's custom link kind. Confirming shop links leaves products as they are. The directory displays source links separately on each merchant's private observation.

The **Seller assistant** tab opens the signed-in listing at `/owner/assistant`. Review and save a private change there. The assistant shows a separate publication or withdrawal review before changing the public listing.

## Request a published product

On the public shop, enter the number of sale units and choose **Review order request**. Check the product revision, pack size and total, then choose **Send order request**. The receipt shows the reference that the seller sees under **Order requests** in the owner workspace. Refresh that section to see a new request. A request awaits seller handling and takes no payment.

To repeat the Chromium walkthrough, point it at an isolated Ah Bakes storefront launched with operator rehearsal enabled. The check publishes the seeded listing if needed and creates one fictional order request. Install the matching Chromium build with `packages/ui/node_modules/.bin/playwright install chromium --only-shell`, then run from the repository root:

```sh
WAKILKU_BROWSER_TEST_ORIGIN=http://127.0.0.1:14317 \
WAKILKU_TEST_OWNER_CODE_FILE=apps/local-storefront/.local/owner-code \
node apps/local-storefront/check-order-ui.mjs
```

## Buyer and seller APIs

The public shop list and catalogue are available at `GET /api/shops` and `GET /api/shops/{shopId}`. A buyer enters order review with `POST /api/shops/{shopId}/buyer-session`. Explicit submission uses `POST /api/shops/{shopId}/orders` with the reviewed product revision, quantity and an idempotency key. Retrying a submission reuses that key. The buyer receipt is scoped to the guest cookie. A signed-in seller can list and open incoming requests at `/api/orders` and `/api/orders/{id}`. A request records the published terms and the buyer's intent. Payment and fulfilment have separate lifecycles. See the [order contract](../../packages/business/ORDER-REQUESTS.md).

Seller setup can read a public URL through `/api/setup/imports`, save a selected offer privately and resume from its import ID. `/api/desk/products/{id}` opens the signed-in seller's conversation for that product. A private save updates the draft. Publication requires its own review and confirmation. See [live import](../../packages/business/LIVE-SOURCE-IMPORT.md).

Private preview artwork uses `POST /api/setup/art` with `source_url` and `product_id`. It returns a shop-scoped image URL under `/api/setup/art/`. A repeat request reuses the generated file, including after server restart. The seller session and current source evidence are checked on each read. Supply `OPENAI_API_KEY` on the server or point `WAKILKU_PROVIDER_ENV` at a private environment file. The image model defaults to `gpt-image-2.5-flare` and can be configured with `WAKILKU_IMAGE_MODEL`. The local app starts the repository's Decision API for source screening when a provider key is available and an external Decision API has not been configured.
