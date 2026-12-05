# Run the local storefront

Use Node 24 and Docker Compose. From this checkout run:

```sh
bash apps/local-storefront/start.sh
```

For side-by-side review with the normal app and its emulator already running, use `bash apps/local-storefront/start.sh --candidate`. The candidate uses port 4318, its own build directory and session cookie, and the same dedicated PostgreSQL rehearsal catalogue. Changes a reviewer confirms are visible on both ports.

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
