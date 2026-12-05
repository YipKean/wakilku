# Shared Live protocol v1 (proposed)

Owner T2. One provider-independent gateway consumed by T1 onboarding, T2 seller and T3 buyer. Gemini Live is the proposed first adapter (voice, sampled camera frames, interruptions, tool calling). Confirm current model identifiers, SDK, media limits, native formats, session recovery, quotas, costs and terms against official provider docs before implementation. OpenAI Realtime is an alternative, not a second mandatory engine. Native app owns mic/camera; MCP does not carry the live media stream.

## Session
`POST /v1/live/sessions` with `agent: onboarding|seller|buyer`, `locale`, requested modalities. Server authenticates, derives user/tenant/role and checks tool access; returns `session_id`, short-lived single-use `ws_ticket` and `ws_url`. Use TLS; avoid credentials in URLs/logs. Browser opens WSS, authenticates via first message with ticket within a short timeout, then receives `session.ready`. Tickets bind identity, origin and session; enforce expiry/revocation and origin checks. Buyer can be anonymous using a server-issued constrained session, never privileged.

## Media
Browser getUserMedia + Web Audio API/AudioWorklet; PCM mono input 16 kHz and output 24 kHz initially (proposed provider-specific assumptions; negotiate and resample as needed), JPEG sampled frames (initial target 1 FPS subject to provider limits), base64 JSON for MVP simplicity, migrate to binary with protocol version if needed. No arbitrary upload URL ingestion or continuous capture without visible user activation. Stop all tracks on close. Limit frame size/rate, audio buffer, session length and concurrent sessions. Explicitly save selected product photos only with user approval; no default raw recording or retention. Use text fallback on denied permission or unavailable provider.

## Message envelope
See `contracts/schemas/live-message.schema.json` and `contracts/examples/live-messages.json`. All messages have `v`, `type`, `session_id`, `seq`, `payload`. Each sender increments sequence independently. The initial MVP sends JSON, not provider-specific wire frames.

| Direction | Type | Payload |
|---|---|---|
| Client → gateway | session.authenticate | ws_ticket |
| Gateway → client | session.ready | modalities, input/output audio format |
| Client → gateway | media.audio | mime_type, data_base64 |
| Client → gateway | media.image | mime_type, data_base64 |
| Client → gateway | input.text | text |
| Client → gateway | input.interrupt | current_turn_id if known |
| Gateway → client | output.audio | mime_type, data_base64, turn_id |
| Gateway → client | output.text | text, turn_id, final |
| Gateway → client | output.interrupted | turn_id |
| Gateway → client | ui.action | kind, resource_id, revision, optional approval_id |
| Gateway → client | tool.status | call_id, tool, status |
| Either | session.close | optional reason |
| Gateway → client | error | code, message, retryable |

`ui.action` renders product/campaign cards or contact actions, never raw executable HTML. Approval occurs via authenticated REST action, not an untrusted voice transcript; voice can request the review card. `tool.status` must not expose private arguments/results. User interrupt clears queued output, cancels provider response where supported and avoids playback of stale turn_id. Reconnect issues a new ticket; resume provider session only when supported, reload confirmed business context, never replay writes automatically. Long operations return accepted job IDs and UI status; do not block streaming on campaign generation.

## Testing
English, Malay and mixed utterances, product prices/quantity, interruptions, noise, permission denial, camera opt-out, session timeout, reconnect, provider failure, tool authorization, stale output, duplicated calls and cost controls. Initial targets for measurement (not promises): time to first audio p50/p95, task success, exact price/quantity extraction, successful cancellation, fallback rate.
