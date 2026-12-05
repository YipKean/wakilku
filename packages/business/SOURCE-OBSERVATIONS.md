# Private real-source preview

Lavaa is a public-storefront observation supplied by PM, not a WakilKu seller account or confirmed catalogue. The exact input is `assets/catalogue-library/seller-sources/lavaa.json` at source commit `1d3529c`. Its stated observation date is 2026-12-05. This backend loads that file without fetching the source sites.

Migration 005 stores it in `source_observations`. It does not create businesses, products, memberships, assets or approvals. Existing catalogue v1 and Ah Bakes fixtures stay separate. Source observations never appear in public catalogue views or buyer MCP reads.

## Local setup

Use Node 24 and a dedicated loopback PostgreSQL database whose name starts with `wakilku_`. With DATABASE_URL set, from the repository root:

```sh
npm --prefix packages/business run migrate
WAKILKU_DEDICATED_REHEARSAL_DB=yes node packages/business/source-observations.mjs load
mkdir -p packages/business/.demo
WAKILKU_DEDICATED_REHEARSAL_DB=yes node packages/business/source-observations.mjs session packages/business/.demo/observations.curl
npm --prefix packages/business run seller:start
```

In another terminal:

```sh
curl --fail-with-body --config packages/business/.demo/observations.curl \
  http://127.0.0.1:8790/v1/source-observations/lavaa
```

The session file is mode 0600 and is never overwritten. Its token is valid for one hour, stored in PostgreSQL only as a hash, and scoped to the observation dataset. Set its `revoked_at` to stop access. These credentials are independent of fictional seller sessions; neither credential authorizes the other's routes. The observation endpoint accepts GET only, uses the existing response envelope and no-store/origin controls, and exposes no publication operation.

## Frontend server integration

The local operator/bootstrap can import these functions after migration:

```js
import { loadLavaaObservation, provisionObservationSession } from '../../packages/business/source-observations.mjs'
await loadLavaaObservation(pool)
const observationToken = await provisionObservationSession(pool, 'lavaa')
```

Keep this token in server memory and use it only for the observation read. An owner-only BFF route must check its browser session before making this upstream request. Do not expose provisioning or database credentials through HTTP, send the token to the browser, or describe the read permission as proof of Lavaa ownership. A limited upstream runtime requires SELECT on source_observations and source_observation_sessions; loading/provisioning use operator INSERT privileges. Buyer roles need no new grants.

`GET /v1/source-observations/lavaa` returns:

```json
{
  "success": true,
  "data": {
    "dataset_id": "lavaa",
    "visibility": "private_observation",
    "source_sha256": "<SHA-256 of the input file bytes>",
    "observation": "<the exact validated source JSON object>"
  },
  "meta": { "request_id": "<UUID>" }
}
```

Missing, expired, revoked, wrong-dataset or seller credentials return 401. Other HTTP methods return 405. Repeating the load with identical bytes is idempotent. Changed source bytes return `source_revision_conflict` and do not overwrite the previous observation; a refresh policy is outside this read-only slice.

Display the source links, observation date and absence of WakilKu seller confirmation. Ladoo is 120 sen (RM1.20), source unit `1 PCS`. Kastard Semperit is 2800 sen and Pandan Gula Melaka Cookies 3200 sen, both `1 QTY`; no pack size is inferred. Almond London has Chocolate at 3200 sen and Matcha at 3500 sen; do not collapse them into a single confirmed price. Locality is only “Puchong, Selangor” as listed. There is no stock, availability, verified street address, media ownership or approval data in this path.

## Verification

The real HTTP/PostgreSQL integration test loads without any seller seed, verifies zero catalogue identity or approval records, compares the HTTP result to the entire input file, restarts the Node server with a new database pool and repeats the read. It checks credential isolation, expiry/revocation, method restrictions, source reload conflicts, and absence from public projections. The buyer database role is denied SELECT on both new private tables. No live seller login, live scraping or seller confirmation was exercised.
