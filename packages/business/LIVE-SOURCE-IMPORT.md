# Private URL imports

Migration 012 adds private imports to catalogue v1. Configure the local Decision API before importing. Unavailable screening holds the import. No cloud provider, search provider, account enrollment or public writes on import. The older curated sample route is still available for its explicit fixture tests; live onboarding uses the routes below and requires no sample evidence.

Authenticated seller + existing shop membership + onboarding claim are required on every request. JSON/envelope/origin/session rules match existing seller routes. Source previews belong to the exact actor and shop; another shop receives 404. POST `/v1/seller/onboarding/claim` with `{}` records an existing verified membership; it does not grant membership.

## Routes

- `POST /v1/seller/source-imports` with `{ "source_url": "https://shop.bohtea.com/product/cameronian-gold-blend-tea-leaves/" }`.
- `GET /v1/seller/source-imports/{import_id}` retrieves the persisted private preview and optional selection receipt.
- `POST /v1/seller/source-imports/{import_id}/select` with `{candidate_index, fields, merchant}`. `fields` is the complete existing Editable product shape, completed/reviewed by the seller. `merchant` is `{name,description}` for an unpublished shop; it must be `null` for a published shop. One selection per preview; identical replay returns the same product, changed replay returns 409. Creates a **new** private product, draft revision 1, and evidence atomically; never merges another product's contents. No external image is converted into an owned asset. Use empty media; upload support is separate.

Create/read data:

```
{import_id,status,reason,retryable,source,merchant,candidates,
 discovered_links,address_evidence,selected,warnings?,requested_url?}
```

`status` is `ready`, `no_offers`, or `read_failed`. Read failure and an empty supported page are distinct and neither creates a product. `reason` preserves timeout/HTTP/size/encoding/source restrictions; timeout/network/429/502/503 are retryable. Unsupported social/platform hosts remain link-only, not authenticated imports. Reserved/example URLs, credentials, local addresses and nonstandard ports are rejected. HTTPS source URLs only. No lookup by merchant name is offered without a real configured search provider.

`source`: `{kind:'public_url',url,sha256,merchant_title,observed_at}`. The canonical URL is the fetched main page. SHA256 binds the extracted evidence tree, **not raw response bytes**. Each field retains its actual source URL (including discovered child pages), extraction method and evidence. Selection adds `product_title`, `import_id`, `candidate_index`, field classifications and private merchant proposal. Claim exposes only the source receipt/title subset plus field classifications; address evidence and notes are not art inputs.

`merchant`: `{name:Sourced|null,description:Sourced|null}`. Metadata is a proposal, not ownership or business verification. `candidates`: `[{candidate_index,fields,missing_fields,evidence}]`. Unknown required product facts are null; empty media/tags are deliberate blank collections; availability is always `unknown` until seller completion. Product prices are integer sen, only extracted from explicit MYR offers. Multiple/ambiguous offers remain missing. Pack and category are not inferred from unrelated shop defaults.

`discovered_links`: `[{kind:'maps'|'social'|'contact',value,sourceUrl,method,evidence}]`. Maps recognize exact Google/Apple/Bing/Waze hosts and map paths; lookalikes are excluded. `address_evidence` is an optional source-provided postal-address string. Both stay private, never create coordinates or auto-save profile links. Canonical business/profile map visibility still needs explicit seller review.

Selection returns `{product_id,product,draft:{revision,data},source,release_mode}`. GET preview's `selected` is an immutable selection receipt; read `/v1/seller/products/{product_id}` for subsequent edits/current revisions. A new preview never modifies old drafts or published values.

## Release and return visits

`release_mode:'onboarding'`: existing onboarding review/confirm binds the exact new product, business revision, profile revision and live source evidence. The reviewed merchant name/description replace the old private fixture identity; a derived slug replaces its placeholder, and previous merchant service area/links are cleared. Address/maps are not copied. Other already-published products in a hidden shop block this first release. Unknown availability still requires completion. Both shop and selected product publish atomically only on explicit confirmation.

`release_mode:'product'`: existing published business/profile remains unchanged. Use the standard product review/publish routes for the new draft. This supports returning sellers without resetting presenter state or renaming their shop.

## Bounds and verification

Public IPv4 DNS validation occurs at connection and on redirects. Eight-second total deadline; 1 MiB per HTML response, three redirects, no credentials/cookies, no scripts executed. At most two same-origin contact/about pages and, only if the initial page has no products, two same-origin catalogue links. Product discovery skips queries and cart/checkout/logout/delete URLs. Remote content is untrusted evidence.

From repository root:

```sh
npm --prefix packages/business run build
npm --prefix primitives/link-import test
DATABASE_URL=postgres://postgres@127.0.0.1:55439/wakilku_t1 node --test packages/business/integration/live-source.mjs
DATABASE_URL=postgres://postgres@127.0.0.1:55439/wakilku_t1 node packages/business/live-source-demo.mjs
```

The last command explicitly performs live reads and creates/drops a fresh isolated local test database. It supplies clearly labeled test-operator completion values, keeps availability unknown, and never publishes. Successful 2026-12-05 run: BOH Cameronian Gold Blend Tea Leaves 1550 sen and unrelated Komugi Black Forest 7900 sen; both persisted via authenticated HTTP, re-read through normal product/import routes, public catalogue empty. Ana Tomy/Bean Shipper returned 403, surfaced as read failures without bypass.
