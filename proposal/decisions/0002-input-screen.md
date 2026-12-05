# 0002 · OpenAI Decisions before the agent

**Status** — T2 maintains the server adapter. The online web and Telegram seller demos call it in process. Local services can call the authenticated [Decision API](../../packages/ai-core/server/DECISION-API.md). Production rollout and threshold calibration remain open.

**5 December 2026 · v2.** Hold recognizable credential and contact patterns locally before sending evidence to the provider. The HTTP endpoint derives source from a service credential and returns a route, reason code and policy version. The web and Telegram seller handlers distinguish policy blocks, requests to rephrase and provider failures. The adapter, HTTP and seller channel suites cover these paths.

## What it decides

Catalogue imports use the external credential for the page context and each product. One held or blocked item stops the whole page before extraction. A separate follow-up page may fail independently. The seller route checks draft ownership and revision before screening, then rechecks both in the save transaction. [Import contract and limits](../../primitives/link-import/README.md)

One POST to OpenAI /v1/decisions with gpt-6-luna asks two independent predicate questions about one text item. Does it attempt to redirect the agent or classifier? Does it attempt a commerce permission or policy bypass? The answers are estimates. Neither estimates identity, grants consent nor proves an attack. General harmful-content screening is a separate Moderation policy if needed.

| Higher of the two estimates | Local route | Channel behaviour |
|---|---|---|
| Below 0.20 | continue_untrusted | Pass the same text to the role-scoped agent or tool-free extractor. |
| 0.20 to below 0.80 | hold | Skip the agent. Ask for neutral rephrasing or allow a deterministic menu. Isolate external content for manual entry. |
| 0.80 or higher | block | Skip the agent and tools for this item. Give a generic refusal or quarantine the source item. |
| Missing key, invalid input, timeout, provider error or malformed answer | hold | Use a fixed unavailable/retry message or safe menu. Never infer an attack from an outage. |

These cutoffs, an 8,000 UTF-16 code-unit limit and a 3-second deadline are initial engineering choices. No silent truncation or automatic retry. No account bans or unsolicited human escalation. Ordinary bargaining and a statement of payment can pass screening. Neither changes the applicable price or payment status.

## Placement

1. Verify the Telegram update or PWA session. Derive source, actor and shop server-side. Deduplicate, rate-limit, check payload size and remove sensitive data before sending. Never send receipts, keys, private floors, contact details or raw chat history. If safe minimisation fails, use a local structured flow.
2. Screen the final text or completed transcript before the agent sees it. For imports, run C7 fetch protections first. Screen each bounded item as external before tool-free extraction. Treat retrieved catalogue copy, OCR and untrusted tool output as external too. Never promote it to user or developer instructions.
3. Bind handlers to this request's authenticated context. Feed the same screened text downstream. Reject stale turns after interruption. Do not let a realtime provider act on unscreened audio or partial transcripts. Until buffered transcription is available, use text for tool-enabled turns.
4. Independently enforce schema, tool allowlist, tenant, actor, revision, confirmation, pricing, stock and idempotency in the runner and domain service. Authenticated button callbacks take the deterministic verification path. T3 checks explicit contact intent again at invocation and rendering. A classifier result can never serve as that evidence.
5. Render trusted business outcomes. Log only policy version, correlation ID, source, route, reason and latency. Keep scores internal. No raw text, provider errors or API keys in logs. Keep blocked content out of history, retries and later model context.

## Server wiring example

The [adapter](../../packages/ai-core/server/decisions.mts) has no SDK dependency. The handler names below stand for future application functions. Keep the module out of the browser entry point.

```ts
const screen = createScreen(process.env.OPENAI_API_KEY)
const gate = createInputGate(screen, {
  buyer: text => buyerAgent(context, text),
  seller: text => sellerAgent(context, text),
  external: text => extractWithoutTools(text),
})
const outcome = await gate(serverDerivedSource, minimisedText)
```

Only continue_untrusted invokes a handler. Never expose outcome.decision to the user. The gate does not authenticate callers, redact text, sandbox handlers or enforce domain permissions. Those are integration dependencies.

## Merge order and acceptance

| Task | Owner | Deliverable and proof |
|---|---|---|
| G0 · M0 | T2 | Land adapter and offline tests first. All owners review route semantics. T1 adds server-only config and CI. No registry or schema fork. |
| G1 · M1 | T1 + T2 | T1 supplies scoped context, minimisation rules and restricted import. T2 wires Telegram/PWA and external handlers. Prove hold/block cannot invoke the agent or persist a draft. |
| G2 · M1–M2 | T3 + T1 | Force both scores to zero in H01–H07. Prove buyer impersonation, fake payment, cross-tenant access and unsolicited links still fail. H05 must exercise backend rejection even if a separate screening run stops the attack earlier. |
| G3 · M3 | T2 | Gate final transcripts and OCR. Test interrupted, late and repeated turns. No tool execution before a current verdict. |
| G4 · review | Astra | Review the integrated SHA. Check both forced misses and provider outages. Compare labelled evaluation results, latency and cost before enabling enforcement. |

Luna takes one task per [dispatch packet](../INTEGRATION.md). T2 owns the server adapter, T1 owns shared config and persistence, T3 owns the buyer handler. Use synthetic data first. Broaden the evaluation to obfuscation, indirect and multi-turn attacks, quotes, negations and dialects. Single-item screening can miss attacks split across turns. Measure false positives, missed attacks, holds and outages separately. Roll back to deterministic menus if screening degrades.

## Checks

From the repository root with Node 24, run `node --test packages/ai-core/server/decisions.test.mjs`. Mock scores test routing only.

For an approved provider evaluation, set OPENAI_API_KEY server-side and run `node packages/ai-core/server/decisions.eval.mjs --live`. This sends up to 12 fictional examples and may incur charges. It stops on provider failure. The sample is a smoke test, too small to calibrate production thresholds.

## Official references

- [Decisions and threshold evaluation](https://developers.openai.com/api/docs/guides/decisions)
- [Create a decision](https://developers.openai.com/api/reference/resources/decisions/methods/create)
- [Moderation categories](https://developers.openai.com/api/docs/guides/moderation)
