# 0001 · PWA setup and Telegram commerce

5 December 2026 · User direction recorded · Implementation details proposed

- Humans and setup agents use the PWA. A seller can start from a link page and have the agent read product information automatically.
- Telegram queries the shared database. A buyer interested in social media may request the public PWA link. Offer social contact or human customer service only when the buyer explicitly asks.
- This direction supersedes the PWA-only buyer journey in the import. It changes the earlier Telegram-only setup. It does not authorise unattended publication, identity sharing or unbounded crawling.

**Interpretation to verify at kickoff** — Retain the earlier confirmed in-bot purchase flow as the default, with separate seller and buyer bots. One configured shop per demo bot, tenant-scoped storage and one public PWA page per business. Start with one supported public source and seller-authorised import. Multi-shop discovery, provider choices and timing remain open.

**Owners** — T1 owns the catalogue, import boundary and transaction services. T2 owns setup and seller interactions plus the shared Telegram transport and tool runner. T3 owns buyer intent, queries and contact UX. All three review new interfaces C7–C9 and tests H01–H08. These allocations extend the pull and need team review.
