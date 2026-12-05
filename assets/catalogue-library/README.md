# Sample catalogue

[catalogue.json](catalogue.json) contains 18 published listings from four fictional Malaysian shops. All prices are demo amounts in MYR sen per sale unit. For example, 960 buys one box of six Kuih Seri Muka squares for RM9.60.

Ah Bakes and its seven listings come from the [buyer rehearsal seed](../../packages/buyer-agent/catalogue.mjs), including the cookie fixture’s original media ID. Show a placeholder whenever an asset has no matching image. The other three shops use sample descriptions, pack sizes, prices and fulfilment terms written for this catalogue. Their contact lists are empty.

## Use the sample

From the repository root, with the buyer plugin dependencies installed, run:

```sh
WAKILKU_CATALOGUE_FILE="$PWD/assets/catalogue-library/catalogue.json" node packages/buyer-agent/server.mjs
```

Join each product’s `business_id` to a business’s `id`. Display `quantity_per_unit` with `unit`, and keep stock status visible on published cards. The three added shops describe pickup and delivery in their profile descriptions. The strict [business schema](../../agamennon-codex/contracts/schemas/business.schema.json) has no structured fulfilment fields, so the adapter returns null for those fields.

## QA examples

Pass these arguments to the buyer plugin’s search tool. Area and availability are separate filters.

| Query | Filters | Expected result |
| --- | --- | --- |
| `biskut` | Puchong, max 2800 sen | Matcha Cookies, RM28 per box of ten, made to order. |
| `pandan kuih` | Bayan Lepas | Six squares for RM9.60 in stock, then a tray of 24 for RM34.80 made to order. |
| `beg canvas` | Shah Alam, in_stock | Indigo tote, RM28.50. The terracotta variant appears with the made_to_order filter. |
| `buku 笔记本` | Johor Bahru | A5 Grid Notebook at RM11.50, then three A6 Pocket Notebooks at RM15. |
| `pulut` | Bayan Lepas, out_of_stock | Pulut Inti, RM8 per pack of four. Switching to in_stock gives zero results. |

Open Kertas Lorong’s profile to check the pickup-only case. Compare it with Lipat Kain’s Saturday delivery in Shah Alam.

## Validate

Run `python3 assets/catalogue-library/validate.py` from the repository root in a Python environment with `jsonschema[format]` installed. It applies the repository schemas with format checks and checks publication, IDs, business references and integer sen.

## Portable SQLite snapshot

Open [wakilku.sqlite](wakilku.sqlite) offline. The `stores`, `store_products`, `product_variants` and `store_links` tables contain publicly observed merchant facts with their source URLs. Amounts are MYR sen. A null sale unit means the source did not specify it. Products priced by variant have their prices in `product_variants`.

For the five shops in the storefront scrape, `product_variants` includes every named option in the shop’s public product listings, including sold-out options. Join `product_variants.product_url` to `store_products.source_url`. Each variant records its source ID, option names and values in `options_json`, price in sen, and the observed availability (1 or 0). Earlier records can have null availability.

The separate `published_catalogue` and `published_links` views use the seller-confirmed Ah Bakes demo export. Anyone holding the file can inspect every table. This is a snapshot, so later edits and withdrawals require a fresh export and rebuild.

From the repository root, with Node 24:

```sh
node assets/catalogue-library/build-sqlite.mjs
sqlite3 -readonly assets/catalogue-library/wakilku.sqlite 'SELECT name, storefront_url FROM stores ORDER BY name;'
WAKILKU_CATALOGUE_DB="$PWD/assets/catalogue-library/wakilku.sqlite" \
WAKILKU_SHOP_ID=00000000-0000-4000-8000-000000000001 npm --prefix packages/buyer-agent start
```
