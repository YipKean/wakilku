# Submission verification

On 5 December 2026, the submission ran on one Mac with Node 26.13.1, PostgreSQL 17 in Docker, the Firebase Auth Emulator and local SQLite files. The seller, public storefront and buyer MCP all used the same published Ah Bakes product. The release used fictional customer details.

## Rehearsal results

| Path | What was observed |
| --- | --- |
| Seller publication | A private seed was absent from buyer reads. The seller reviewed the exact RM28 box of ten, confirmed publication and retried with the original key. The retry returned the existing result. |
| Product image | The original published seed had a legacy media ID with no image bytes. The operator staged the bundled illustration, reviewed it, explicitly withdrew and republished the exact fictional listing. The public JPEG and the image inside the MCP shortlist came from the same approved asset. The image itself says “Demo illustration.” |
| Buyer discovery | A real local MCP client found the published item, selected it and opened its product page. Twelve pieces required two whole boxes and RM56 before delivery, RM6 over the buyer’s RM50 budget. Selection alone produced no enquiry. |
| Pickup enquiry | An explicit pickup request committed one shop-scoped SQLite receipt. Replaying the same ID returned its receipt. The authenticated seller could read and mark it handled. |
| Guest order request | The buyer reviewed two boxes, provided fictional contact details and confirmed RM56. The guest and the owning seller could open the receipt. The seller list omitted contact details. Replaying after a lost HTTP acknowledgement produced one request. |
| Restart | The application processes were stopped and restarted against the same Postgres volume and SQLite file. A fresh seller login could retrieve the published product, original order request and original handling timestamp. |
| Campaign | The connected seller chat loaded the published product, approved the current campaign revision and exported text containing Matcha Cookies at RM28. The export ran locally. |
| Browser routes | Chromium exercised private sign-in, the signed-in seller assistant, publication controls, the public shop, directory selection, guest ordering and seller receipt detail. Mobile and desktop views were exercised. |
| Private products | The authenticated seller could create and reopen private products in the same shop. The PostgreSQL integration suite verified the new creation path. |
| First shop release | In an isolated onboarding database, a held snapshot left the shop and product hidden. A test-only screen cleared the exact saved fixture. The seller supplied availability, reviewed, and released both records together. A sibling private product stayed hidden. |
| Telegram pickup | The real buyer and seller handlers ran with simulated Telegram transport, a local MCP, HTTP receiver and SQLite. The seller's answer was routed to the originating buyer chat. The release receiver also passed its local authenticated health check. |

## Repeatable checks

| Command or entry point | Result |
| --- | --- |
| `bash ops/submission/check.sh` | Fresh checkout with locked dependencies. 254 application, PostgreSQL, contract and adapter tests, 18 link-import tests, and one real Firebase emulator integration test. All **273 passed**, with zero skipped. Both TypeScript checks passed. |
| Seller language diagnostics (included above as separate scripts) | 26 scripted diagnostic assertions plus four language variants passed. The model responses in scripted cases are synthetic. |
| Python catalogue and schema checks | The portable SQLite rebuild, public/private visibility, and foreign-key checks passed. Public catalogue assets validated for four businesses and 18 products. Seed JSON schemas, Live examples and OpenAPI references passed. |
| `npm run build --prefix packages/ui` and `npm test --prefix packages/ui` | Six Playwright checks passed across narrow and wide layouts, including keyboard review/confirm and accessibility assertions. |
| `apps/local-storefront/check-order-ui.mjs` | Explicit guest consent, RM56 total, interrupted-response retry, reload and seller receipt detail passed in local Chromium. |
| `apps/local-storefront/integration/assistant.mjs` and `integration/setup.mjs` in the same directory | The browser checks use isolated fictional records. See the storefront instructions for their ports, test databases, operator code and the first-release screen fixture. |
| `node ops/submission/rehearse.mjs` and `--check-saved` | Public HTTP and MCP data matched the seller's publication. One consented enquiry and one guest request per run. The persistence check reads back the saved records. |
| `bash ops/submission/telegram.sh check` | The connected local receiver authenticated the pickup worker configuration. |
| `npm run typecheck --prefix video` | The merged video compositions passed TypeScript. The pitch deck's embedded local image and video paths resolved. |

The release rehearsal on 5 December returned listing revision **4**, enquiry `7d0c0f93-9cdb-48a1-8ad4-6b190dbbd84a` and order request `4addb3be-3c48-4a92-9958-f69cc7b0ff14`, totalling **5600 sen**. These references belong to the local fictional database on the presentation Mac. A fresh checkout generates its own.

See the [runbook](../../ops/submission/README.md), [portable browser checks](../../apps/local-storefront/README.md) and [source and storage diagrams](diagrams.md).

## Integration decisions

The initial remote `main` already contained the catalogue, decision guardrails, paged buyer search and Telegram pickup replies. We incorporated the team’s subsequent onboarding and ordering backend, pitch media, canonical seller workspace, directory, private multi-product creation, and the captured onboarding film through upstream `927ca2d`. We also merged the Telegram seller orders and publishing branch. Where two browser frontends overlapped, the submission uses the team’s current frontend and retains tests for private review, dropped responses, receipt privacy and scoped access.

The merged buyer code includes the local team's scoped contact buttons and an explicit confirmation card. The standalone buyer default remains port 8787. The submission uses 18877 and the live PostgreSQL-backed HTTP catalogue. The bundled SQLite catalogue, larger fictional bakery, installed plugin assets, pitch films and older prototypes are separate rehearsal material. No scraped merchant records were promoted into the submission shop.

## Remaining scope

| Capability | Submission boundary |
| --- | --- |
| Payment, reserved stock, accepted orders and fulfilment | Guest checkout records a request with status `requested`. The seller can inspect its contact and terms. Payment capture, acceptance and delivery fulfilment are outside the release. |
| Live Telegram and hosted ChatGPT | Local HTTP, MCP, widget interaction and Telegram handlers were tested. External bot delivery and the hosted ChatGPT connection were untested in this release. Both live bot workers require dedicated credentials. |
| External AI, live imports and generated artwork | The submission launcher keeps external AI off. Provider-dependent imports hold until screening is available. The first-release positive test uses an explicit fixture screen. No live AI, transcription or image generation was used as acceptance evidence. |
| Live media, social posting and event delivery | Realtime media uses a text mock. Social distribution supports manual export. Committed campaign/discovery events were exercised by direct replay; there is no continuously running outbox dispatcher in this stack. |
| Telegram committed-order totals | The adapter expects a compatible committed-order reporting endpoint. The local buyer order-request API has a different contract. The seller views incoming requests in the storefront. |
| Running beyond this Mac | Loopback binding, a fictional seller mapping, emulator identity and Docker trust authentication are choices for this local presentation. A public deployment needs its own authentication and deployment configuration. |
