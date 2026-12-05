# Website structure and social-link discovery

Date: 2026-12-05. Requested by Yi Hong for the isolated T1 link-import primitive on main.

The draft now includes `siteStructure` with sourced headings and same-origin contact, about, and catalogue page hints. Social candidates also come from business JSON-LD `sameAs` and HTML `rel=me`. These candidates require seller review and establish neither ownership nor account authorization.

The fetcher reads up to two contact/about pages linked from the initial page. Follow-up redirects stay on the initial final origin. Existing address checks apply at every hop. All requests share one deadline; each page has the existing body and redirect limits. The importer retains initial results on follow-up failure and merges only deduplicated destinations with their original source evidence.

T1 owns this isolated parser/fetcher experiment. It does not replace T2's planned setup extractor or freeze C7. T3's explicit-request contact rules remain unchanged. There is no model invocation, script execution, recursive crawl, product-page traversal, or social-platform content import.

Verification covers structure and metadata, duplicate destinations, two-page and one-level limits, source evidence, failed follow-up redirects, and existing price/address/input behavior. Run `npm --prefix primitives/link-import run typecheck` and `npm --prefix primitives/link-import test`.
