# WakilKu architecture

The submission runs on one computer. The storefront is the seller and guest-buyer web application. The business API owns publication and order requests in PostgreSQL. The MCP server reads the same published catalogue and sends explicitly authorized enquiries to a local receiver. See the [three diagrams](docs/submission/diagrams.md) and the [startup and storage map](ops/submission/README.md).

## Code and ownership

| Component | Responsibilities |
| --- | --- |
| [Local storefront](apps/local-storefront/) | React public shop, shop directory and signed-in seller workspace. Its Node server manages browser sessions, enforces mutation origin and delegates to the business API. |
| [Business service](packages/business/) | Seller membership, guest sessions, source evidence, product and profile drafts, exact-revision approvals, publication, order requests, audit and transactional outbox. Published reads and approved photo bytes are accessible without a seller credential. |
| [Seller agent](packages/seller-agent/) and [approvals](packages/seller-approval/) | Multilingual private drafts and review. The connected assistant calls the business service. Changing a public listing requires a reviewed catalogue command. Standalone chat and its sample import also support independent rehearsals. |
| [Buyer agent](packages/buyer-agent/) and [discovery](packages/discovery/) | Paged search, product selection, current terms, images, whole-pack arithmetic in integer sen and consent-bound contact. The release selects the live public HTTP reader. The repo retains its standalone SQLite, PostgreSQL and export readers. |
| [Seller receiver and inbox](packages/seller-agent/enquiries.mjs) | Persists enquiry receipts in shop-scoped SQLite, deduplicates retries and serves authenticated pickup routing. The owner reads or handles receipts through the business API. |
| [Marketing](packages/marketing/) | Generates campaign drafts from a published product, binds approval to a revision and exports text. The connected editor rechecks seller access and current publication. |
| [Input screening](packages/ai-core/server/DECISION-API.md) and [link import](primitives/link-import/) | Screen source text before extracting review candidates. Offline or uncertain decisions pause the import. The release starts the loopback Decision API with external provider calls disabled. |
| [Telegram](apps/telegram/PICKUP.md) and [buyer worker](packages/buyer-agent/telegram/) | Optional separate buyer and seller bot workers. A local routing database binds a pickup answer to the originating buyer chat. Telegram itself is an external transport. |
| [Live gateway](apps/live-gateway/) | In-process text transport and interruption tests. Realtime media providers sit outside the local submission. |
| [Pitch](pitch/) and [video](video/) | Presentation, speaker notes and bundled films, including the staged concept story. |

T1 owns identity, the business service and storage. T2 owns seller actions, Telegram transport, approvals and marketing. T3 owns discovery, buyer interaction and consent. The [team protocols](proposal/PROTOCOLS.md) and [historical acceptance matrix](proposal/ACCEPTANCE.md) give the wider product scope. The [release evidence](docs/submission/verification.md) identifies what ran on this computer.
