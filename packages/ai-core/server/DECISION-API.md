# WakilKu Decision API

Call `POST /v1/decisions` before sending an untrusted text item to an agent or extractor. The web and Telegram seller demos use the same screen directly in their online turns. The catalogue importer calls it over HTTP with the external credential before extracting each page. [Import setup](../../../primitives/link-import/README.md)

## Run locally

From the repository root with Node 24.2 or newer, start the service with a fresh seller credential. This example deliberately clears the OpenAI key for the process so you can test the outage path without a provider call.

```sh
export WAKILKU_DECISION_SELLER_TOKEN="$(openssl rand -hex 32)"
OPENAI_API_KEY= node packages/ai-core/server/decision-http.mjs &
decision_pid=$!
```

Once the listening address appears, run this in the same shell.

```sh
curl --silent --show-error http://127.0.0.1:4313/v1/decisions \
  -H "Authorization: Bearer $WAKILKU_DECISION_SELLER_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"text":"Matcha cookies, RM28 per box of 10."}'
```

The response includes a server-generated request ID.

```json
{
  "success": true,
  "data": {"policy_version": "wakilku-screen-v2", "route": "hold", "reason_code": "unconfigured"},
  "meta": {"request_id": "e7ea49c1-e8a9-4e39-9dd1-d87604fb9296"}
}
```

Stop the example with `kill "$decision_pid"`. For live screening, start the same program with a server-side `OPENAI_API_KEY` that has Decisions access. An eligible text item can incur one billable request. `PORT` changes the listening port. The executable binds to IPv4 loopback.

## Connect a caller

Configure a distinct service token for each source you use. The variables are `WAKILKU_DECISION_BUYER_TOKEN`, `WAKILKU_DECISION_SELLER_TOKEN`, and `WAKILKU_DECISION_EXTERNAL_TOKEN`. Each takes 32–128 base64url characters. The credential identifies the calling service's input source. The caller authenticates the person, checks shop scope and chooses the correct source credential before making this request.

Send only the `text` field. Each request accepts one nonblank item of up to 8,000 UTF-16 code units inside a 64 KiB UTF-8 JSON body. Each configured source has a budget of 30 requests per minute per process. Keep receipts, private price floors, keys and personal details out of the item. The local check recognizes common email, Malaysian mobile, OpenAI key, Telegram bot token, bearer token and PEM private-key formats. Other sensitive data needs handling at the source.

| Route | Reason code | Caller action |
| --- | --- | --- |
| `continue_untrusted` | `below_threshold` | Pass the exact text to the source-bound handler. Run the usual permission, consent and confirmation checks before any action. |
| `hold` | `sensitive_input` | Ask the user to remove private details or use a structured local flow. The provider received zero requests for this item. |
| `hold` | `risk_uncertain` | Stop the turn and offer rephrasing. |
| `block` | `risk_high` | Stop the turn and give a generic refusal. |
| `hold` | `unconfigured`, `unavailable`, `invalid_response` | Offer a later retry or an offline flow. |

Only proceed on HTTP 200 with `success: true`, a supported policy version and an explicit `continue_untrusted`. A 200 response can also mean hold or block. Treat timeouts, unreadable responses and unknown routes as a hold. Errors use the shared `success: false`, `error`, `meta` envelope. Invalid requests receive 400, credentials 401, unknown paths 404, unsupported methods 405, size violations 413, media errors 415, rate limits 429 with `Retry-After`, and internal failures 503.

The process writes one JSON line for each completed screen with its request ID, source, route, reason code, policy version and latency. Submitted text and predicate scores stay out of this log. Each invocation evaluates one item. A decision has no authority to publish a listing, verify payment or approve an order.

## Verify

Run the offline HTTP and adapter tests from the repository root.

```sh
node --test packages/ai-core/server/decision-http.test.mjs packages/ai-core/server/decisions.test.mjs
```

The policy record describes the two predicates, score thresholds and opt-in live evaluation. [Input screen policy](../../../proposal/decisions/0002-input-screen.md)
