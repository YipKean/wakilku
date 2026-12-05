# WakilKu

WakilKu lets a Malaysian seller review a listing before buyers see it. In the submission demo, Ah Bakes publishes Matcha Cookies at RM28 per box of ten. A shopper can compare whole-pack prices, ask the shop a pickup question, or submit an order request with a contact destination. The seller sees the enquiry and the order request in separate views.

## Start the submission

Use Node.js 24.7 or later, npm, Bash and Docker Compose with Docker running. Run from the repository root. First startup installs locked dependencies and obtains the PostgreSQL 17 image.

```sh
bash ops/submission/start.sh
```

Use `bash ops/submission/start.sh background` to leave the demo running after closing the terminal. Open the [public shop](http://127.0.0.1:4317/) or the [seller workspace](http://127.0.0.1:4317/owner). For offline sign-in, use the private local rehearsal code in `apps/local-storefront/.local/owner-code`. The generated code is valid for one hour after startup. Restart the submission services to issue a fresh code.

On a fresh checkout, open a second terminal in the repo. The following command publishes the exact checked-in fictional fixture with its labelled demo illustration through the seller API. It leaves seller-edited listings for manual review. Subsequent runs recognize the published illustration.

```sh
node ops/submission/illustrated-fixture.mjs --publish-demo-illustration
node ops/submission/rehearse.mjs
```

The rehearsal signs in through the local Auth Emulator, finds the listing over MCP, checks the RM56 subtotal, sends a fictional pickup enquiry, marks it handled and submits a separate guest order request. Each run creates one new enquiry and one new order request. To verify the last receipts after a restart, use `node ops/submission/rehearse.mjs --check-saved`. Use `bash ops/submission/start.sh stop` to stop the application processes.

## Present and verify

| Open | What to do |
| --- | --- |
| [Shop directory](http://127.0.0.1:4317/shops) | Choose a published shop and review its catalogue. |
| [Seller assistant](http://127.0.0.1:4317/owner/assistant) | Check the private draft and confirm the exact revision before publishing or withdrawing. |
| [Seller order requests](http://127.0.0.1:4317/owner/orders) | Open a request to see the submitted contact details and the terms the buyer reviewed. |
| [Buyer MCP](http://127.0.0.1:18877/mcp) | Connect a local Streamable HTTP client and ask for matcha cookies in Puchong. The endpoint accepts MCP requests. |
| [Seller chat and campaigns](http://127.0.0.1:18879/) | Load the connected listing, review its campaign and export approved text. |
| [Presentation](pitch/presentation.html) · [speaker notes](pitch/deck-brief.md) · [submission answers](pitch/submission.md) | Open the pitch from a local checkout. The films and product captures are bundled. |

The [submission runbook](ops/submission/README.md) covers ports, storage, optional Telegram workers and regression checks. The [architecture, user journey and data flow](docs/submission/diagrams.md) describe the running system. The [release evidence](docs/submission/verification.md) records the checks and outstanding work.

The [product proposal](proposal/README.md) describes the wider plan. Agents start with [AGENTS.md](AGENTS.md).
