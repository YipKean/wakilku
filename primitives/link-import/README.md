# Link import

Turn one seller-supplied URL into candidates for review. The importer requires Node 20.18.1 or newer. Its tests use a local Decision API fixture.

```sh
cd primitives/link-import
npm ci
npm run typecheck
npm test
npm run build
```

For a real import, start the Decision API with Node 24.2 or newer and a server-side `OPENAI_API_KEY`. Give the Decision API and importer the same external service credential. From the repository root, in one shell:

```sh
export WAKILKU_DECISION_EXTERNAL_TOKEN="$(openssl rand -hex 32)"
node packages/ai-core/server/decision-http.mjs &
decision_pid=$!
# After the service reports its listening address:
node primitives/link-import/dist/cli.js --html primitives/link-import/test/shop.html --source https://example.com/shop/
kill "$decision_pid"
```

Use a single URL argument to fetch a page. Both modes send the source URL, selected page metadata and public listing fields to the local Decision API. Live scoring can incur a provider charge per item. The importer uses `127.0.0.1:4313` by default. Set `WAKILKU_DECISION_PORT` to match a custom Decision API `PORT`. [Decision API setup](../../packages/ai-core/server/DECISION-API.md)

The CLI writes one JSON result to stdout. It exits with code 1 for a failure. The result may contain seller contact links and source text. Keep stdout out of shared logs.

## Result contract

Use `await extractDraft(html, sourceUrl)` for supplied HTML or `await importUrl(url)` to fetch a page. Both return the union defined in `source.ts`.

| Status | Meaning |
| --- | --- |
| `draft` | Review available candidates. `draft.missingFields` identifies remaining information by field path. |
| `needs_input` | `reason` is `link_only` for a recognized hosted source, or `no_candidates` for a page with no usable evidence. The partial draft retains the source URL. |
| `failed` | The URL, network request, response, or CLI input failed. `reason` identifies the failure. |

Each page produces one review draft. Its shared metadata and each JSON-LD product must all receive `continue_untrusted` before extraction starts. A block returns `failed` with `import_blocked`. A hold, unavailable service, or unsupported policy version returns `import_held`. Both results omit the draft. This also applies if an earlier product on the same page cleared. A stopped follow-up page contributes zero destinations to the initial page.

The importer holds pages with more than 24 product records and holds screening items above 8,000 UTF-16 code units before sending them. Each eligible page uses at most 25 Decisions requests. Form inputs, scripts outside product metadata, and unrecognized product fields are omitted from screening and extraction.

Every candidate carries a value, source URL, extraction method, and short evidence. Page metadata and headings can suggest a business name. A JSON-LD Product with a name can suggest a product. A single Offer with an explicit MYR amount can supply an exact integer price in sen. Multiple or aggregate offers leave the price open. A matching UnitPriceSpecification with a reference quantity of one can supply the unit. Explicit Offer availability can supply an `availability` candidate. It never supplies a numeric stock quantity. Missing fields remain absent. Images remain URL references.

WhatsApp and Shopee URLs appear separately as possible ordering destinations. Linktree, WhatsApp, supported Shopee domains, Instagram, Facebook and TikTok sources go directly to manual input. All candidates and links require seller review. Seller identity and publication approval belong to the authenticated onboarding flow.

`socialDestinations` retains Instagram, Facebook, and TikTok links from page anchors or a supplied social URL. These are navigation candidates, not ordering destinations or connected accounts. A social-only draft still asks for an ordering destination. The eventual Telegram experience shows verified social links only on an explicit buyer request, as defined by [C8](../../proposal/PROTOCOLS.md).

`siteStructure` records up to 30 headings and 30 same-origin page links classified as contact, about, or catalogue from their paths and labels. These are structural hints, not verified business facts. Navigation, header, and footer links retain their region in the evidence. Business JSON-LD `sameAs` and HTML `rel="me"` links also supply social candidates. This uses static markup, not model reasoning or browser execution.

The URL importer follows at most two contact/about links found on the initial page to discover additional social and ordering destinations. It deduplicates exact URLs, keeps each candidate's page of origin, and retains the initial draft with a warning if a follow-up fails. It does not follow links recursively or merge products from those pages.

This standalone result is not the frozen shared C7 schema. See the [integration decision](../../proposal/decisions/0003-link-import-destinations.md) for ownership and remaining application work.

## Fetch limits

The adapter reads the initial page and at most two information pages with a shared eight-second network deadline, a 1 MiB body cap per page, and at most three redirects per page. Follow-up pages and their redirects must remain on the initial page's final origin. Each hop must use HTTP(S) without URL credentials. It accepts public IPv4 only. The socket lookup checks all IPv4 answers and returns a validated address directly to Node. Literal addresses are validated before requesting. Local names and special-use addresses are rejected. Network operators with internally routed public address space need their own egress controls.

The parser reads static HTML. It does not execute scripts, resolve remote JSON-LD contexts or references, follow product links, contact ordering destinations, or download images. Client-rendered catalogs and prices available only as prose require seller input. The offline CLI reads a local fixture in memory.
