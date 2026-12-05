# Integration strategy

## Social accounts
T1 owns official connectors; T2 owns campaign orchestration and invokes connector after validating approval. T1 provides capability flags per connection: can_publish, supported media formats, can_read_analytics, token status. Start Instagram/Facebook only when account eligibility, scopes, app review and test accounts support it. TikTok direct posting can have additional review/visibility restrictions; validate before promising. WhatsApp/Shopee initially safe public contact/marketplace links, not posting/order integration. Manual fallback exports caption, assets, instructions and schedule; label exported, never published. Track confirmed provider post IDs, platform errors and consent. Webhooks, when used, verify signature and deduplicate.

## MCP / ChatGPT / Dots
T1 owns remote `/mcp` Streamable HTTP adapter using official MCP SDK, compatible OAuth authorization (PKCE etc. as required by host), resource metadata/discovery and role-scoped tools. Public discovery returns only published products; private seller operations require authenticated business membership. T2/T3 supply their tools using shared registry. Server-side approval remains mandatory for consequential actions, including calls from an external host. Return structured content and optional host-supported product/campaign cards; verify actual Apps SDK and host constraints. Do not assume plugin approval, Dots availability, or host microphone/camera compatibility. Native PWA is always independent and provides full Live experience. No automatic crawling or universal discovery guarantee by all external AI agents.

## Verification references (starting points, not fetched/verified for this handoff)
- Gemini API documentation: https://ai.google.dev/gemini-api/docs/live
- OpenAI developer docs: https://developers.openai.com/
- MCP specification: https://modelcontextprotocol.io/
- Meta developer docs: https://developers.facebook.com/docs/
- TikTok developer docs: https://developers.tiktok.com/
- Supabase docs: https://supabase.com/docs

Confirm current supported versions, model IDs, quotas, auth scopes, callback rules, API review requirements, privacy and billing before using real providers. Maintain fake adapters for CI and demo; never label mocks real integration.
