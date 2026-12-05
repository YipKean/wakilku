# Offline Ah Bakes sample

Open `ah-bakes.sqlite` in any SQLite browser. No application, dependencies or network access are required. All records are fictional. This is a teammate fixture, not an application migration or a frozen shared contract.

The approved Matcha Cookies product is **2800 sen, MYR, per box of 10**. Its stable ID is `22222222-2222-4222-8222-222222222222`. Availability is made to order; stock is unknown (`NULL`). A separate pending import proposes **3000 sen** with source evidence. The proposal does not change the approved product.

## Buyer catalogue query

From the repository root:

```sh
sqlite3 -readonly -header -column primitives/link-import/sample-db/ah-bakes.sqlite \
  "SELECT product_id, name, price_sen, currency, unit, quantity_per_unit FROM published_catalogue WHERE shop_id = '11111111-1111-4111-8111-111111111111';"
```

Or paste this into a SQLite browser:

```sql
SELECT product_id, name, price_sen, currency, unit, quantity_per_unit
FROM published_catalogue
WHERE shop_id = '11111111-1111-4111-8111-111111111111';
```

The view exposes only approved public fields and requires both product and shop to be published. Teammates should query it for buyer demos, with the shop scope supplied by their mock adapter. Money stays in integer sen; presentation code formats 2800 as RM28.00.

**The view is not an access-control boundary.** Anyone holding this file can read every table. SQLite supplies no seller authentication or row-level authorization here. Do not give a future model unrestricted SQL access or treat a caller-supplied shop ID as authenticated scope.

## Seller/import testing only

Inspect the pending change and its evidence:

```sql
SELECT p.id AS product_id, p.price_sen AS approved_sen,
       i.proposed_price_sen, i.status, i.revision AS import_revision,
       i.source_url, i.source_item_key, i.observed_at,
       i.extraction_method, i.price_evidence
FROM products AS p
JOIN private_import_revisions AS i ON i.product_id = p.id
WHERE p.shop_id = '11111111-1111-4111-8111-111111111111';
```

Expected amounts are 2800 and 3000. `observed_at` is a fixed fictional observation time, not evidence of a live fetch. Pack quantity was explicitly confirmed in this fixture. No contact links, customer records, credentials or real seller data are included.

On a disposable writable copy, simulate withdrawal and roll it back:

```sql
BEGIN;
UPDATE products SET status = 'unpublished'
WHERE id = '22222222-2222-4222-8222-222222222222';
SELECT * FROM published_catalogue; -- No rows
ROLLBACK;
```

These direct mutations are for fixture testing only. Real seller changes must use authenticated domain services and exact-revision confirmation. This database has no approval service, audit/outbox, Telegram adapter or persistence integration with the TypeScript experiment.

## Rebuild and verify

Python 3's standard library is sufficient. Build into a fresh path; the builder refuses to overwrite a working database.

```sh
python3 primitives/link-import/sample-db/build.py --output /tmp/ah-bakes-rebuilt.sqlite
python3 primitives/link-import/sample-db/verify.py
```

`seed.sql` contains the schema and deterministic records. Verification copies the shipped database to a temporary directory, checks integrity and foreign keys, verifies both prices and visibility, then compares SQL dumps from two fresh rebuilds with that copy. It leaves the shipped file unchanged. Rebuild equality covers schema and rows, not SQLite file bytes.
