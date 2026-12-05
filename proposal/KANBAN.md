# Workstream Kanban

| Status | Workstream | Owner | Next action or outcome |
| --- | --- | --- | --- |
| To do | Storefront fixture | Seller engineering | Correct the extra “a” in the local Matcha Cookies description during fixture maintenance. The tracked seed already has the intended text. |
| Waiting for owner | T2 · Seller confirmation | Kean | Do you approve binding confirmation to the reviewed product revision and applying a retry only once? [Catalogue v1 decision](decisions/0008-catalogue-v1.md) |
| Done | T3 · Buyer visibility | zhi Heng | Approved catalogue v1 at `21dba87` on 5 December after all four PostgreSQL visibility checks passed. [Decision](decisions/0008-catalogue-v1.md) · [Test evidence](../packages/buyer-agent/integration/withdrawal-replay.md) |
| Done | T1 · Catalogue contract | Yi Hong | Approved the T1 baseline at `21dba87` on 5 December. [Recorded decision](decisions/0008-catalogue-v1.md) |
| Done | Storefront · Local seller sign-in | Seller engineering | The Ah Bakes Seller account can sign in through the Firebase emulator, open the private workspace and sign out. [Walkthrough](../apps/local-storefront/README.md) |

Use one row per task. Move it between **To do**, **In progress**, **Waiting for owner** and **Done**. For a decision, name the human who can answer and link the evidence they need. After they reply, record their decision and move the row to its next state.
