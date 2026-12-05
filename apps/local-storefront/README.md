# Run the local storefront

Run `bash apps/local-storefront/start.sh --onboarding` for the seller and buyer UI on port 4320. Open [Shops](http://127.0.0.1:4320/shops), [Seller setup](http://127.0.0.1:4320/owner/setup), or [Orders](http://127.0.0.1:4320/owner/orders). Startup reuses the local sign-in emulator or starts it if needed.
Use Node 24 and Docker Compose. From this checkout run:

```sh
bash apps/local-storefront/start.sh
```

For side-by-side review with the normal app and its emulator already running, use `bash apps/local-storefront/start.sh --candidate`. The candidate uses port 4318, its own build directory and session cookie, and the same dedicated PostgreSQL rehearsal catalogue. Changes a reviewer confirms are visible on both ports.

Set `WAKILKU_STOREFRONT_PORT` to choose a browser port. The business API takes an available loopback port by default. Set `WAKILKU_SELLER_API_PORT` when another local service needs its address. For example, port 18881 serves `http://127.0.0.1:18881/v1/public/businesses/00000000-0000-4000-8000-000000000001/catalogue`. Seller routes still require a seller session.

Open http://127.0.0.1:4317/owner and choose **Sign in with Google**. Select **Ah Bakes Seller** on the Firebase Auth Emulator screen. The seeded account uses a fictional email address and requires no password. **View public shop** opens the buyer view. **Sign out** revokes the seller session. The owner session lasts up to one hour.

Open **Buyer enquiries** to read a receipt and mark it handled. To connect an existing receiver, set `WAKILKU_ENQUIRY_DB` to its absolute SQLite path before starting the storefront. See the [receiver setup](../../packages/marketing/HANDOFF.md#ah-bakes-on-one-machine).

The startup command launches the Google provider emulator at 127.0.0.1:9099 for project `demo-wakilku`. Its account chooser uses the Google iframe client script. Authentication runs locally. Lavaa observation reads also require an active mapped seller session. The browser holds a separate HttpOnly cookie. Firebase and dataset bearer credentials are not stored in browser storage.

For a fully local browser login, start with `WAKILKU_OPERATOR_REHEARSAL=yes bash apps/local-storefront/start.sh`, use the expanded **Local rehearsal code** form and read the private code from `apps/local-storefront/.local/owner-code`.

The public directory is at `/shops`. A shop link such as `/shops#shop=00000000-0000-4000-8000-000000000001` loads that shop’s published projection.

The isolated first-release profile starts with `WAKILKU_OPERATOR_REHEARSAL=yes bash apps/local-storefront/start.sh --onboarding` while the default emulator is running. Open `http://127.0.0.1:4320/owner/setup` and read the code from `apps/local-storefront/.local/wakilku_onboarding-owner-code`. Enter an authorized public URL and choose **Read page**. To exercise the bundled fictional snapshot in rehearsal, enter `https://ah-bakes.example/` in the same field. Both paths require source screening. Without a configured screening provider they hold and the draft remains private. **Edit draft manually** opens the existing private draft. When the saved snapshot clears, select current availability, save it, review the shop and product, then explicitly confirm the first publication. The separate proof profile writes its code to `.local/wakilku_onboarding_proof-owner-code`.

In Seller setup, paste the HTTPS URL of your shop or product page. Choose **Read page**, select a product and fill in any missing details before saving your private draft.

The startup script builds the existing business service and React components, starts the dedicated Compose project `wakilku_local_storefront`, migrates its `wakilku_storefront` database and seeds a fictional Ah Bakes shop. Repeated startup preserves edits and publication state. Ctrl-C stops the app. To also stop its database while retaining data, run:

```sh
docker compose -p wakilku_local_storefront -f apps/local-storefront/compose.yaml stop
```

Start the local Decision API and give the storefront the same `WAKILKU_DECISION_EXTERNAL_TOKEN`. On **Shop setup**, **Read page** sends the entered source for screening. A cleared import updates the name, price and unit in the private draft. Check the retained pack size, media and availability. If screening holds the import or the page has no readable offers, open the seller workspace to edit the draft or add a product. [Import setup](../../primitives/link-import/README.md)

Change the name, description or price in RM in the owner view and choose **Save private draft**. Review the publication card and confirm. Reload the buyer view to see the published product. Review withdrawal and confirm it to remove the product from the public catalogue. An expired or stale review requires a fresh review. For conflicting edits, reload the workspace to obtain the current draft.


The browser uses same-origin JSON endpoints. The Node server verifies the owner cookie and mutation origin before forwarding requests. It keeps per-login upstream tokens in server memory. The public read forwards no bearer and uses the business service's published projection. The database and both HTTP listeners bind to loopback. The operator maps one emulator UID to the seeded shop membership. The isolated database uses local trust authentication.

**Improve storefront** uses the current public profile and published products to suggest missing details. **Edit shop links** opens a separate private draft. Select a channel, enter a title and an HTTPS destination, then save. Review the ordered list and location setting before confirming what buyers will see. Maps, bookings and other labeled destinations use the catalogue's custom link kind. Confirming shop links leaves products as they are. The directory displays source links separately on each merchant's private observation.

The **Seller assistant** opens the signed-in listing at `/owner/assistant`. Review and save a private change there. The assistant shows a separate publication or withdrawal review before changing the public listing.

## Request a published product

On the public shop, choose **Request an order**. Enter the number of sale units, your name and a phone number or email. Review the total and contact details, then choose **Send order request**. The buyer and the owning seller see the same reference. The seller can open the receipt under **Customer orders** to read the buyer’s contact details. A request awaits seller handling and takes no payment.

To repeat the Chromium walkthrough, point it at an isolated Ah Bakes storefront launched with operator rehearsal enabled. The check publishes the seeded listing if needed and creates one fictional order request. Install the matching Chromium build with `packages/ui/node_modules/.bin/playwright install chromium --only-shell`, then run from the repository root:

```sh
WAKILKU_BROWSER_TEST_ORIGIN=http://127.0.0.1:14317 \
WAKILKU_TEST_OWNER_CODE_FILE=apps/local-storefront/.local/owner-code \
node apps/local-storefront/check-order-ui.mjs
```

The first-release Chromium check uses a fresh, dedicated `wakilku_onboarding` database and the previously built `.local/onboarding` browser bundle. It starts a temporary local app and a test Decision listener, first holding the sample and then allowing only the exact inputs from the committed fixture. The check publishes that fictional shop. From the repository root:

```sh
(cd apps/local-storefront && node ../../packages/ui/node_modules/vite/bin/vite.js build --outDir .local/onboarding)
WAKILKU_SETUP_TEST_DATABASE_URL=postgres://postgres@127.0.0.1:PORT/wakilku_onboarding \
node apps/local-storefront/integration/setup.mjs
```

## Buyer and seller APIs

The public shop list and catalogue are available at `GET /api/shops` and `GET /api/shops/{shopId}`. A buyer enters order review with `POST /api/shops/{shopId}/buyer-session`. Explicit submission uses `POST /api/shops/{shopId}/orders` with the reviewed product revision, quantity and an idempotency key. Retrying a submission reuses that key. The buyer receipt is scoped to the guest cookie. A signed-in seller can list and open incoming requests at `/api/orders` and `/api/orders/{id}`. A request records the published terms and the buyer's intent. Payment and fulfilment have separate lifecycles. See the [order contract](../../packages/business/ORDER-REQUESTS.md).

Seller setup can read a public URL through `/api/setup/imports`, save a selected offer privately and resume from its import ID. `/api/desk/products/{id}` opens the signed-in seller's conversation for that product. A private save updates the draft. Publication requires its own review and confirmation. See [live import](../../packages/business/LIVE-SOURCE-IMPORT.md).

Private preview artwork uses `POST /api/setup/art` with `source_url` and `product_id`. It returns a shop-scoped image URL under `/api/setup/art/`. A repeat request reuses the generated file, including after server restart. The seller session and current source evidence are checked on each read. Supply `OPENAI_API_KEY` on the server or point `WAKILKU_PROVIDER_ENV` at a private environment file. The image model defaults to `gpt-image-2.5-flare` and can be configured with `WAKILKU_IMAGE_MODEL`. The local app starts the repository's Decision API for source screening when a provider key is available and an external Decision API has not been configured.
