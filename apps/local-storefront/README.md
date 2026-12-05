# Run the local storefront

Use Node 24 and Docker Compose. From this checkout run:

```sh
bash apps/local-storefront/start.sh
```

Open http://127.0.0.1:4317/ for the buyer view. For seller access, open the same address with path `/owner`. Enter the code from `apps/local-storefront/.local/owner-code`. The owner session lasts one hour. Restarting the app rotates the code and retains the catalogue.

The seller selects the saved source explicitly. Other URLs use manual entry. The public shop displays the approved Ah Bakes illustration from the walkthrough design.

The startup script builds the existing business service and React components, starts the dedicated Compose project `wakilku_local_storefront`, migrates its `wakilku_storefront` database and seeds a fictional Ah Bakes shop. Repeated startup preserves edits and publication state. Ctrl-C stops the app. To also stop its database while retaining data, run:

```sh
docker compose -p wakilku_local_storefront -f apps/local-storefront/compose.yaml stop
```

Choose **Use the Ah Bakes link**, then **Create draft from link** to import the saved source snapshot. It updates name, price and unit in the private draft. Check the retained pack size, media and availability. To edit manually, choose **Open current draft**.

Change the name, description or price in RM in the owner view and choose **Save private draft**. Review the publication card and confirm. Reload the buyer view to see the published product. Review withdrawal and confirm it to remove the product from the public catalogue. An expired or stale review requires a fresh review. For conflicting edits, reload the workspace to obtain the current draft.

In the owner workspace, **View Lavaa source** opens a separate read-only observation of Lavaa Homemade Cookies with its source date, listed units and first-party product links. The server loads the checked-in source record into PostgreSQL and uses a separate dataset-scoped grant for the read. Publishing in the owner workspace applies only to the fictional Ah Bakes listing.

The browser uses same-origin JSON endpoints. The Node server verifies the owner cookie and mutation origin before forwarding requests. It keeps the seller bearer in memory. The public read forwards no bearer and uses the business service's published projection. The database and both HTTP listeners bind to loopback. This fixture uses operator-provisioned demo identity and local PostgreSQL trust authentication.
