# WakilKu · Central proposal

For the current T3 presentation, follow the [dot demo decision](decisions/0003-dot-demo.md) and [rehearsal guide](../packages/buyer-agent/README.md). The milestones below describe the wider application.

**5 December 2026 · Hybrid channel decision · Application planned · Input screen prototyped**

A Malaysian home seller sets up a shop with an agent in the PWA. The agent can read the seller's product links and prepare a catalogue for review. The buyer shops in Telegram. Both channels use the same confirmed records. A buyer who explicitly asks for social media or human help can choose that route.

**Start here** — Read the [channel decision](decisions/0001-channels.md), [protocols](PROTOCOLS.md) and [hybrid acceptance tests](ACCEPTANCE.md). Astra uses the [dispatch and merge runbook](INTEGRATION.md). Luna takes one task from one lane.

## One shop, two ways to buy

1. **Set up.** The seller signs in to the PWA, creates a Linktree-style page and selects existing links to import. The setup agent reads supported public sources. It shows source evidence, missing fields and conflicts. Voice, camera and manual entry work when import fails.
2. **Review.** The seller corrects price, unit, stock and rules, then confirms the exact revision. Only confirmed public fields appear on the page or in Telegram. Publication triggers a private campaign draft and a discovery update.
3. **Shop in Telegram.** The bot backend queries current catalogue data directly in PostgreSQL through scoped repositories. The model receives permitted results. The normal conversation stays in the bot through pricing, cart, checkout and payment review.
4. **Switch only on request.** “Instagram kedai?” gets the verified social link or public PWA page. “Nak cakap dengan manusia” gets the configured human support option. A product enquiry, purchase request, low offer or search failure triggers neither. No automatic forwarding or identity sharing.
5. **Keep outcomes distinct.** A committed order, verified payment, social referral and consented lead are separate records. An external purchase is unknown unless independently verified.

## What changed and what stays

The local pull from 56b57f0 to d5c3d50 imported Agamennon (5b11bee) and assigned three owners (d5c3d50). The [18 incoming Markdown files](../agamennon-codex/) stay with their contracts and validator. The assignment commit resolves the older “fill names” entry. WakilKu remains the repository title. Branding is open.

| Earlier WakilKu decision | Pulled handoff | Central decision |
|---|---|---|
| D01–D02 · One shop, two Telegram bots, seller voice and menus | Multi-business PWA, public profiles and Live | PWA for human/agent setup and public reading. Telegram for buying and seller decisions. One shop per demo bot, second tenant for denial tests. |
| D03–D04 · Name, price, stock and human review | Rich catalogue, media and availability | Add source-assisted drafts. Confirm changes. Store explicit stock separately from availability. |
| D05–D06.4 · Hard policy, tiers, private floor, counter, quota and owner exception | Published prices and discovery | Keep the pricing service and private exception flow. A discount approval is distinct from connecting a buyer to a human. |
| D07–D08.2 · Cart, quote, atomic reservation, receipt review and expiry | Referral only, no checkout | Retain single-shop Telegram checkout as the working interpretation. Add request-only contact. No marketplace or cross-shop cart. |
| D09–D10 · SQLite, isolated sessions, official bilingual messages | PostgreSQL, role tools and outbox | Propose PostgreSQL for both channels. Keep isolated context and server-rendered amounts/outcomes. |
| D11 and demo · Adaptive skills and read-only decision board | Campaign generation, export and buyer search | Keep redacted demo evidence. Campaign draft/export follows publication. Advisory, projector polish and real posting come later. |
| A/B/C technical lanes, six-hour build | T1/T2/T3 domains, illustrative four weeks | Use named owners and milestone exits. Neither timetable proves feasibility. |

## First layer before agent processing

The [OpenAI Decisions integration](decisions/0002-input-screen.md) screens for instruction overrides and commerce abuse. Uncertain or unavailable results pause agent processing. A low score still requires every role, approval and contact check. The server adapter exists. Channel integration and live evaluation remain open.

## Dedicated lanes

| Lane | Human owner | Carries forward | Supplies to other lanes |
|---|---|---|---|
| [T1 · Digitise](lanes/T1.md) | Yi Hong | B's authority, commerce and audit | Shared contracts, import fetcher, auth, catalogue queries, transactions, outbox |
| [T2 · Promote](lanes/T2.md) | Kean | A's bots/voice and C's seller agent | Setup assistant, Telegram transport, approval service, Live, campaigns |
| [T3 · Connect](lanes/T3.md) | zhi Heng | C's buyer agent and B's access checks | Telegram buyer handlers, intent rules, cart experience, discovery and consent |

## Delivery priorities

- **First integration M0–M1** — Freeze the shared interfaces. Import one supported page into a private draft, confirm in the PWA, query the same product from Telegram and test both requested and unrequested handoffs.
- **Core demo M2** — Add Telegram voice listing, deterministic bargaining, seller approval, checkout and payment safeguards. Rehearse Kak Siti's RM30 pending order. Keep the independent RM28 cookie fixture for catalogue and referral tests.
- **Expanded MVP M3** — Complete shared Live voice/camera, buyer voice, campaign review/export and consent. Report the imported acceptance matrix separately. Buyer visual search, real social scheduling, analytics and MCP remain stretch.
- **Open at kickoff** — Confirm checkout interpretation, supported import sources, bot-to-shop mapping, policy/expiry settings, stack, provider and delivery budget. Human owners approve shared interfaces. No accounts, permissions, provider capabilities or implementation are assumed.

## Source references

- [Earlier specification and D01–D11](../WakilKu-Project-Specification.html) · [Demo](../WakilKu-Demo-Plan.html)
- Archived rehearsal plans · [A](../archive/lanes/WakilKu-Lane-A-Telegram-and-Voice.html) · [B](../archive/lanes/WakilKu-Lane-B-Backend-and-Security.html) · [C](../archive/lanes/WakilKu-Lane-C-Agents-and-Dashboard.html)
- [Pulled index](../agamennon-codex/README.md) · [Owners](../agamennon-codex/docs/02-ownership.md) · [Decisions](../agamennon-codex/planning/decisions.md) · [Acceptance A01–A17](../agamennon-codex/planning/acceptance.md)
