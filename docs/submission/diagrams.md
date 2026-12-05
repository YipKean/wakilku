# WakilKu submission diagrams

[Printable diagrams](WakilKu-diagrams.pdf) · [Local runbook](../../ops/submission/README.md) · [Verification](verification.md)

## Architecture

The browser API and the business API are two loopback listeners in the same Node process. The buyer MCP uses the public HTTP projection. A seller lookup or publication uses an authenticated command. All services shown below run on the presentation computer.

```mermaid
flowchart LR
  browser["Buyer or seller<br/>web browser"] --> web["Storefront and browser API<br/>4317"]
  client["Local MCP client"] --> mcp["Buyer MCP<br/>18877"]
  desk["Seller chat and campaigns<br/>18879"] --> api["Business API<br/>18881"]
  web --> auth["Firebase Auth Emulator<br/>9099"]
  web --> api
  mcp -->|published terms and photos| api
  mcp -->|consented enquiry| receiver["Enquiry receiver<br/>18878"]
  receiver -->|recheck terms| api
  receiver --> inbox[("SQLite<br/>enquiries and pickup threads")]
  api -->|shop inbox| inbox
  api --> pg[("PostgreSQL 17<br/>catalogue and orders")]
  api -->|screen import| screen["Decision API<br/>18880"]
  desk --> campaign[("SQLite<br/>campaign revisions")]
  classDef actor fill:#f4f1e8,stroke:#8a7c63,color:#2d322c
  classDef store fill:#e4f3ec,stroke:#247459,color:#123f31
  class browser,client actor
  class pg,inbox,campaign store
```

The Decision API holds provider-dependent imports in offline mode. Optional Telegram workers use the same local buyer service and pickup inbox. Their delivery transport is external.

## User journey

Two buyers can discover the same product and choose different next steps. A pickup enquiry produces an inbox receipt. An order request requires a separate review, contact destination and confirmation.

```mermaid
sequenceDiagram
  actor S as Seller
  participant W as WakilKu
  actor B as Buyer
  S->>W: Sign in and review the private listing
  W-->>S: Matcha Cookies, RM28 per box of 10
  S->>W: Confirm this revision for publication
  B->>W: Find matcha cookies in Puchong
  W-->>B: Show the published listing and illustration
  B->>W: Can I buy 12 cookies for RM50?
  W-->>B: Two boxes give 20 cookies for RM56 before delivery
  alt Ask about pickup
    B->>W: Select the listing and confirm the pickup enquiry
    W-->>S: New shop inbox receipt
    S->>W: Mark the enquiry handled
  else Submit an order request
    B->>W: Review two boxes, add contact and confirm
    W-->>B: Requested · RM56 · receipt reference
    W-->>S: Open the private request and contact details
  end
```

The full-stack rehearsal exercises both choices independently. A received request awaits the seller. Payment capture, stock reservation and fulfilment are outside this journey.

## Data flow

Seller identity and shop membership govern private writes. Publication makes a specific revision and its approved media visible. The order service calculates money from that revision and scopes the receipt to the buyer and shop.

```mermaid
flowchart TB
  seller["Seller session + private draft"] --> review["Review exact fields, revision and photo"]
  review -->|explicit confirmation| commit["Publish in one transaction"]
  commit --> stored[("PostgreSQL<br/>product, audit and outbox")]
  stored --> public["Published shop projection<br/>product ID, revision, price, pack, media"]
  public --> budget["Buyer MCP<br/>recheck selection and calculate whole packs"]
  public --> order["Guest order request<br/>reviewed revision, quantity, contact, confirmation"]
  budget -->|consent + request ID| enquiry["Receiver rechecks shop and displayed terms"]
  enquiry --> inbox[("SQLite receipt<br/>request ID, topic, product, handling time")]
  order --> record[("PostgreSQL request<br/>price snapshot, total, private contact")]
  inbox --> owner["Authenticated seller inbox"]
  record --> receipt["Guest and seller receipt detail"]
  record --> audit["Audit and outbox<br/>identifiers only for the order event"]
  classDef store fill:#e4f3ec,stroke:#247459,color:#123f31
  class stored,inbox,record store
```

An exact retry reuses its receipt. Contact details are omitted from the seller's order list and from the order event. Committed outbox rows persist locally. The campaign and discovery replay tests deliver events explicitly.

Implementation references include the [business HTTP service](../../packages/business/seller-server.mjs), [order request transaction](../../packages/business/order-requests.mjs), [buyer MCP](../../packages/buyer-agent/server.mjs), [enquiry receiver](../../packages/seller-agent/enquiries.mjs) and [process configuration](../../ops/submission/services.mjs).
