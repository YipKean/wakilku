# PostgreSQL catalogue slice

T1's persistent catalogue reads the imported JSON Schemas directly and preserves the canonical Ah Bakes UUIDs. The SQLite sample stays an independent offline fixture. Interfaces remain candidates for owner review, as recorded in [the decision](../../proposal/decisions/0006-postgres-catalogue-candidate.md).

For the integrated seller route, use [the session and MCP runbook](SELLER-HTTP.md). It wires T2's real handler through a server-verified fictional session and tests T3's PostgreSQL MCP mode. The original demo below still uses the isolated test approval adapter.

## Local setup

Requires Docker Compose, Node.js 20.18 or newer and npm. From the repository root:

```sh
docker compose -p wakilku-catalogue-dev -f packages/business/compose.yaml up -d --wait
export DATABASE_URL=postgres://postgres@127.0.0.1:55439/wakilku_t1
npm --prefix packages/business ci
npm --prefix packages/business run migrate
npm --prefix packages/business run seed
npm --prefix packages/business run typecheck
npm --prefix packages/business test
```

The disposable container binds port 55439 to loopback. Trust authentication is only for fictional local testing. Do not expose it externally. Local scripts refuse non-loopback hosts and database names without the wakilku_ prefix.

Migrations are transactional and checksum-tracked. Repeating migration or seed does not reset records. Seed creates a published fictional business, a private pending-review product at 2800 sen per box of 10, a fictional owned asset and seller/buyer/other-shop memberships. The media UUID is a fixture reference only. No image is downloaded. Availability is made_to_order; no stock quantity is invented.

Tests create fresh wakilku_test_* databases and delete only those databases afterward. The local user needs CREATEDB. The supplied container user has it.

## Durable demo

Start with the freshly seeded private product. The demo uses a mock authenticated actor and test approval adapter. Each command starts a new Node process.

```sh
npm --prefix packages/business run demo -- publish
docker compose -p wakilku-catalogue-dev -f packages/business/compose.yaml restart catalogue-db
docker compose -p wakilku-catalogue-dev -f packages/business/compose.yaml exec -T catalogue-db pg_isready -U postgres -d wakilku_t1
# Continue once pg_isready reports accepting connections.
npm --prefix packages/business run demo -- verify-published
npm --prefix packages/business run demo -- replay
npm --prefix packages/business run demo -- private-update
npm --prefix packages/business run demo -- withdraw
npm --prefix packages/business run demo -- read
```

Publication returns product 00000000-0000-4000-8000-000000000002, 2800 MYR sen, box/10 and revision 2. Replay adds no audit or event. A private draft at 3000 leaves the public price at 2800. Withdrawal removes the product from current public reads. The mock command is saved under ignored .demo/ for replay. The demo checks its starting state instead of resetting data.

Stop without deleting the volume:

```sh
docker compose -p wakilku-catalogue-dev -f packages/business/compose.yaml stop
```

To rehearse afresh, stop this project and use another Compose project name with its own fresh volume. Keep the same new name throughout that rehearsal.

## Candidate ports

Construct Catalogue(pool, approvals). Context is { actorId, businessId } from a trusted authentication adapter. PostgreSQL membership determines the role; a caller-provided role grants no authority. The core port has no login service; local HTTP routes are described in SELLER-HTTP.md.

| Method | Behavior |
| --- | --- |
| getDraft(context, productId) | Seller-only private fields and draft revision. |
| saveDraft(context, productId, expectedDraftRevision, fields) | Validates the complete editable field set against the canonical schema. Advances the private revision without changing the public record. No retry-key contract yet. |
| prepareConfirmation(context, productId, action, expectedRevision, draftRevision) | Returns reviewed fields and a challenge bound to actor, business, resource, action, revisions and content digest. |
| confirm(context, command) | Atomically consumes approval and writes product, audit, outbox and retry result. |
| readPublished(businessId) | Current businesses/products snapshot with explicit public fields. Scope comes from a trusted adapter. |

Actions are publish and withdraw. Command fields are productId, action, expectedRevision, draftRevision, approvalId, idempotencyKey and requestId. Idempotency scope is actor/business/action/key. Membership is checked before replay. Identical completed requests return their saved outcome before expiry or revision checks. Changed payloads fail. Replaying an old publication after withdrawal never republishes it; current reads remain authoritative. Product locks and advisory retry locks serialize competing commands. Withdraw before publishing edited fields with another confirmation.

ApprovalPort exposes issue(tx, binding) and consume(tx, approvalId, binding). Both must use the provided transaction client and avoid network calls. The test-support adapter uses durable PostgreSQL expiry and consumption. Its test_approvals table is absent from the application migration. It is not T2's production approval service.

Successful audit rows contain actor, shop, product, action, revision and request ID. Rejections return DomainError reason codes; persistent rejection audit is not implemented. Events follow the seed envelope with product.published.v1 or product.unpublished.v1 and product_id/revision data. The outbox stores events; dispatch and per-consumer retries are not implemented.

## Buyer handoff and boundaries

Pass readPublished results to the existing buyer adapter's search and productDetails functions. Integration tests do this without editing T3 files. T3 still uses its fixture/file adapter until its owner wires the query port on each request. A saved JSON snapshot does not provide live synchronization. Contact-intent checks remain T3-owned.

SQL views published_catalogue and published_businesses filter current product/business visibility and expose only allowed fields. They are not database authorization boundaries. Pool credentials belong to the trusted server, never to buyers or models. Production read credentials, RLS and auth bindings remain integration work.

Real: PostgreSQL persistence, transactions, membership, revisions, schema validation, audit/outbox and current queries. Mock: identity, approval adapter and seeded asset ownership. Absent: onboarding record creation endpoint, importer wiring, asset upload, PWA, Telegram/dot transport, event dispatch, business visibility commands, commerce and payment.

Schema source is agamennon-codex/contracts, imported at 5b11bee9b98daf3e4bca51c00ccf60c35d397ff9. It is not a recorded reviewed freeze. No alternate shared JSON schema is introduced. The canonical product/business IDs end in 0002/0001; the SQLite sample's independent IDs are not substituted.
