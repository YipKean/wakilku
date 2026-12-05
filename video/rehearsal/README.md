# Rehearse the one-order film

From the repository root, build the locked business and link-import dependencies with `npm run build --prefix packages/business`. Use Node 24 and a running Docker daemon with the `postgres:17-alpine` image available locally.

Run `bash video/rehearsal/run-order.sh`. The script creates and stops a disposable PostgreSQL container, starts the actual storefront and shop HTTP service on random loopback ports, and suppresses external providers. It prints a fresh receipt and saves the transcript in the temporary directory. To capture a fresh file elsewhere, set `WAKILKU_ORDER_DEMO_OUTPUT` to an unused destination. The [film evidence](../public/order-demo/receipt.json) keeps the original recorded ID.

The fictional seller signs into the pre-provisioned Ah Bakes workspace via the local operator login and claims it. The public catalogue is empty. The real seller bot handles the listing message, exact local draft confirmation, `/publish` and the separate publication button. After publication the guest buyer opens a storefront buyer session and submits a request through the ordinary storefront API. The same explicit submission is retried with the same key. The buyer receipt and the authenticated owner list show the same request, and the second submission produces no duplicate.

Telegram network calls are simulated. The bot’s built-in `/orders` reader uses the authenticated shop service and reports the matching reference. The bundled film transcript predates that reader and used a demo adapter for the same list. The result is a saved buyer request for one box. Seller acceptance, payment, reservation and fulfilment are outside the rehearsal.
