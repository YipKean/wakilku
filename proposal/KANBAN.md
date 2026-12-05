# Workstream Kanban

| Status | Workstream | Owner | Next action or outcome |
| --- | --- | --- | --- |
| Done | Published catalogue handoff | T1 → buyer engineering | Buyer engineering loaded the [portable snapshot](../output/buyer-handoff/ah-bakes-published.json) through MCP. [Cross-machine handoff](https://github.com/YipKean/wakilku/issues/1) |
| Done | Storefront sources | T1 | Verified 21 stores, 34 products and 76 sourced links. [Backend evidence](../packages/business/EVIDENCE.md) |
| Done | Seller workspace and public storefront | Design, seller engineering and UX audit | Four-locale redesign, storefront suggestions, private drafts and confirmed public links passed the [independent walkthrough](../design/audits/walkthrough.md). |
| Done | Storefront fixture | Seller engineering | Corrected the Matcha Cookies description through seller review and publication. |
| Waiting for owner | T2 · Seller confirmation | Kean | Do you approve binding confirmation to the reviewed product revision and applying a retry only once? [Catalogue v1 decision](decisions/0008-catalogue-v1.md) |
| Done | T3 · Buyer visibility | zhi Heng | Approved catalogue v1 at `21dba87` on 5 December after all four PostgreSQL visibility checks passed. [Decision](decisions/0008-catalogue-v1.md) · [Test evidence](../packages/buyer-agent/integration/withdrawal-replay.md) |
| Done | T1 · Catalogue contract | Yi Hong | Approved the T1 baseline at `21dba87` on 5 December. [Recorded decision](decisions/0008-catalogue-v1.md) |
| Done | Storefront · Local seller sign-in | Seller engineering | The Ah Bakes Seller account can sign in through the Firebase emulator, open the private workspace and sign out. [Walkthrough](../apps/local-storefront/README.md) |

Use one row per task. Move it between **To do**, **In progress**, **Waiting for owner** and **Done**. For a decision, name the human who can answer and link the evidence they need. After they reply, record their decision and move the row to its next state.
