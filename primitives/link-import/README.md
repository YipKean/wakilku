# Link import

Turn one seller-supplied URL into candidates for review. Run from the repository root with Node 20.18.1 or newer.

```sh
cd primitives/link-import
npm ci
npm run typecheck
npm test
npm run build
node dist/cli.js --html test/shop.html --source https://example.com/shop/
node dist/cli.js https://fiveloavesbakery.shop/
```

The CLI writes one JSON result to stdout. It exits with code 1 for a failure. The result may contain seller contact links and source text. Keep stdout out of shared logs.

## Result contract

Use `extractDraft(html, sourceUrl)` for supplied HTML or `await importUrl(url)` to fetch a page. Both return the union defined in `source.ts`.

| Status | Meaning |
| --- | --- |
| `draft` | Review available candidates. `draft.missingFields` identifies remaining information by field path. |
| `needs_input` | `reason` is `link_only` for a recognized hosted source, or `no_candidates` for a page with no usable evidence. The partial draft retains the source URL. |
| `failed` | The URL, network request, response, or CLI input failed. `reason` identifies the failure. |

Every candidate carries a value, source URL, extraction method, and short evidence. Page metadata and headings can suggest a business name. A JSON-LD Product with a name can suggest a product. A single Offer with an explicit MYR amount can supply an exact integer price in sen. Multiple or aggregate offers leave the price open. A matching UnitPriceSpecification with a reference quantity of one can supply the unit. Explicit Offer availability can supply an `availability` candidate. It never supplies a numeric stock quantity. Missing fields remain absent. Images remain URL references.

WhatsApp and Shopee URLs appear separately as possible ordering destinations. Linktree, WhatsApp, supported Shopee domains, Instagram, Facebook and TikTok sources go directly to manual input. All candidates and links require seller review. Seller identity and publication approval belong to the authenticated onboarding flow.

`socialDestinations` retains Instagram, Facebook, and TikTok links from page anchors or a supplied social URL. These are navigation candidates, not ordering destinations or connected accounts. A social-only draft still asks for an ordering destination. The eventual Telegram experience shows verified social links only on an explicit buyer request, as defined by [C8](../../proposal/PROTOCOLS.md).

`siteStructure` records up to 30 headings and 30 same-origin page links classified as contact, about, or catalogue from their paths and labels. These are structural hints, not verified business facts. Navigation, header, and footer links retain their region in the evidence. Business JSON-LD `sameAs` and HTML `rel="me"` links also supply social candidates. This uses static markup, not model reasoning or browser execution.

The URL importer follows at most two contact/about links found on the initial page to discover additional social and ordering destinations. It deduplicates exact URLs, keeps each candidate's page of origin, and retains the initial draft with a warning if a follow-up fails. It does not follow links recursively or merge products from those pages.

This standalone result is not the frozen shared C7 schema. See the [integration decision](../../proposal/decisions/0003-link-import-destinations.md) for ownership and remaining application work.

## Fetch limits

The adapter reads the initial page and at most two information pages with a shared eight-second network deadline, a 1 MiB body cap per page, and at most three redirects per page. Follow-up pages and their redirects must remain on the initial page's final origin. Each hop must use HTTP(S) without URL credentials. It accepts public IPv4 only. The socket lookup checks all IPv4 answers and returns a validated address directly to Node. Literal addresses are validated before requesting. Local names and special-use addresses are rejected. Network operators with internally routed public address space need their own egress controls.

The parser reads static HTML. It does not execute scripts, resolve remote JSON-LD contexts or references, follow product links, contact ordering destinations, or download images. Client-rendered catalogs and prices available only as prose require seller input. The offline CLI reads a local fixture in memory.
