# Workstream Kanban

| Status | Workstream | Owner | Next action or outcome |
| --- | --- | --- | --- |
| Done | Published catalogue handoff | T1 → buyer engineering | Buyer engineering loaded the [portable snapshot](../output/buyer-handoff/ah-bakes-published.json) through MCP. [Cross-machine handoff](https://github.com/YipKean/wakilku/issues/1) |
| Done | T3.0/1 · Dot shopping tools | zhi Heng | The buyer searches published listings, sees the product picture, compares pack costs and chooses a listing. Selection rechecks terms before showing reviewed shop links. Yi Hong’s portable SQLite and JSON produce the same card. [Demo and checks](lanes/T3.md#rehearse-in-dot) |
| Done | T3 · Anonymous product enquiry adapter | zhi Heng | Explicit requests can reach one configured shop bot. A local receiver verified scope, acknowledgements, retries and withdrawal. Without a configured recipient the buyer sees that the shop has no connected bot. [Receiver tests](../packages/buyer-agent/selection.test.mjs) |
| Done | T3 · Venue search and selection | zhi Heng | In `zhii_dot`, “Find matcha cookies” attached the Ah Bakes card on the first reply. Choosing the cookies revealed the reviewed links. The live shop has no registered bot. [Rehearsal and limitations](lanes/T3.md#rehearse-in-dot) |
| To do | C3 · Register discovery with the dispatcher | Yi Hong (T1) with Kean (T2) and zhi Heng (T3) | Register the T3 handler per authorized shop. Exercise outbox retries, out-of-order delivery and recovery with campaign and discovery consumers. [Handler contract and replay evidence](../packages/buyer-agent/integration/withdrawal-replay.md) |
| To do | Shop-specific seller bot | Kean (T2) with Yi Hong (T1) | Provide the verified receiver for the shop and its durable request-ID handling. T3 can then show one acknowledged enquiry across a retry against that receiver. [Recipient and handoff criteria](lanes/T3.md#cross-team-handoffs) |
| To do | T3.2 · Commerce | Yi Hong (T1), Kean (T2), zhi Heng (T3) | T1 supplies the C9 commands, T2 seller decisions and payment callbacks, and T3 the buyer flow. Demonstrate the priced offer through payment and retry cases in [H05–H08](ACCEPTANCE.md). |
| To do | T3.3 · Voice, referrals and consented leads | Kean (T2), Yi Hong (T1), zhi Heng (T3) | Bind the shared voice and Telegram handlers. Agree the anonymous activation and revocable consent operations, then verify scoped access and replay. [Dependencies and evidence required](lanes/T3.md#cross-team-handoffs) |
| Done | Storefront sources | T1 | Verified 21 stores, 34 products and 76 sourced links. [Backend evidence](../packages/business/EVIDENCE.md) |
| Done | Seller workspace and public storefront | Design, seller engineering and UX audit | Four-locale redesign, storefront suggestions, private drafts and confirmed public links passed the [independent walkthrough](../design/audits/walkthrough.md). |
| Done | Storefront fixture | Seller engineering | Corrected the Matcha Cookies description through seller review and publication. |
| Waiting for owner | T2 · Seller confirmation | Kean | Do you approve binding confirmation to the reviewed product revision and applying a retry only once? [Catalogue v1 decision](decisions/0008-catalogue-v1.md) |
| Done | T3 · Buyer visibility | zhi Heng | Approved catalogue v1 at `21dba87` on 5 December after all four PostgreSQL visibility checks passed. [Decision](decisions/0008-catalogue-v1.md) · [Test evidence](../packages/buyer-agent/integration/withdrawal-replay.md) |
| Done | T1 · Catalogue contract | Yi Hong | Approved the T1 baseline at `21dba87` on 5 December. [Recorded decision](decisions/0008-catalogue-v1.md) |
| Done | Storefront · Local seller sign-in | Seller engineering | The Ah Bakes Seller account can sign in through the Firebase emulator, open the private workspace and sign out. [Walkthrough](../apps/local-storefront/README.md) |

Use one row per task. Move it between **To do**, **In progress**, **Waiting for owner** and **Done**. For a decision, name the human who can answer and link the evidence they need. After they reply, record their decision and move the row to its next state.
