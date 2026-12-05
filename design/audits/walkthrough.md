# Seller setup and public storefront acceptance

## Final redesigned localhost candidate

**PASS for the redesigned local walkthrough on port 4318** at / and /owner. The passed assets are entry 24c19be09f973662a5358265c09ec3f99ca46d6aa38b84f3d292901b797b65ad, login 67b89e6e6dbc405e35d9625022a77bd2449c5d5019f161f148b49c12dbde98c8 and CSS f182055e02f84e55cf35d80aa437ac6a44ec8662bb96eac153337f5f76b4e7f2. Independently hashed browser-served bytes. Engineering performed the writes between the observations.

| Task | Before and after evidence | Disposition |
| --- | --- | --- |
| Preserve link review and seller attribution | Before confirmation the owner editor contained the two attributed BOH Tea links while an independent signed-out buyer saw only Contact seller. [Private before](evidence/integrated-8825bb43/before-owner.png) · [Public before](evidence/integrated-8825bb43/before-buyer.png) | Pass |
| Verify the actual mobile destinations | After confirmation both attributed links appeared on the signed-out storefront. At 360px, opening each reached the BOH Tea Malaysia Instagram profile and the official BOH Tea shop. Three link controls measured 328px wide. Four locales fit at 360, 390 and 1280px. [Public after](evidence/final-24c19be0/after-buyer.png) | Pass |
| Keep the next edit private | After confirmation a fourth YouTube reference was present only in the signed-in editor. The completed shop-link suggestion disappeared. The unchecked map-link permission named map links in all four locales. The separately approved public service area remained Puchong, Selangor. [Private after](evidence/final-24c19be0/after-owner.png) | Pass |
| Buyer offer and existing contact action | Corrected Matcha Cookies description, RM28 per box of ten and made-to-order status rendered. Existing Contact seller still opens example.com/contact, a documentation destination for the fictional shop. | Fixture limitation: no working Ah Bakes contact channel was demonstrated |

The directory, focus, search recovery and suggestion-action results from the preceding cuts are recorded below. The final check covered changed copy, buyer link layout and state separation. Physical-device and fluent editorial reviews remain outside this verdict. PM owns release and the requested user review precedes commit or push.

## Storefront redesign

Historical checkpoints below show how the directory and link findings were closed. The [storefront redesign card](../../proposal/KANBAN.md) is in progress with design and seller engineering.

| Priority | Screen | Baseline observation and acceptance check | Evidence | Disposition |
| --- | --- | --- | --- | --- |
| 1 | Authenticated source directory | The prior source view exposed Lavaa alongside the Ah Bakes workflow. In the rebuilt directory, identify all 20 distinct merchants, switch between sources, verify their facts and return to the list. Preserve signed-in merchant identity and keep private observations out of the buyer view. | [Previous source detail](evidence/firebase-1ab78bb4/source-detail.png) | Directory flow passed on 4318; see early retest below |
| 2 | Public offer and contact | Separate Catalogue and Shop links sections each introduce a single item. Check price, pack and fulfilment beside the offer and one clearly reachable contact action. Check the synthetic description typo. | [360px public baseline](evidence/overhaul-baseline-buyer-360.png) | Sent to owners |
| 3 | Owner login | View public shop precedes sign-in; emulator instructions lead the login panel. Check visual priority, chooser account, return focus on dismissal, language persistence and sign-out. | [360px login baseline](evidence/overhaul-baseline-owner-360.png) | Sent to owners |
| 4 | Improve storefront | For each visible SEO or storefront suggestion, identify the specific issue and follow its action to the intended editable field. Verify the proposed change stays private before seller confirmation. Check meaning and action labels in all four locales. | Exact integrated build pending | Open |
| 5 | Seller social and custom links | Compare unconfirmed, reviewed and published link states against the signed-out buyer page. On mobile, inspect each public label and destination, then open approved links and record the landing host/path or app handoff. Check merchant scope when switching sources, long labels in four locales, and keyboard focus on return. | Request prepared synthetic link states so the audit can stay read-only | Open |

On the exact redesign build, exercise phone tasks in four languages, inspect desktop and zoom, and record the served revisions and observed limits here.


### Integrated suggestions and links, port 4318

**Final acceptance pending fixture and build handoff.** The entry, lazy login and stylesheet fetched from the browser matched 8825bb43b66c80dc15e98b43d4e97261a1a588b16fd79a633f73df4dc133f31b, ab1df0e2a96fbdab3f995fb36efaf4933260a311192665c30ad3c86dfa25e68d and 4abe47dcfecf9687c660d2a3da84b40a10ab59b1dfc89c80b72457da562145c6. Authenticated at /owner with Ah Bakes Seller; reopened / after signing out. No catalogue or profile writes.

| Check | Result on this build | Disposition |
| --- | --- | --- |
| Private suggestion | The prompt to add a working shop link opens Edit shop links. Enter moves focus to the editor heading after loading. Owner entry, editor and buyer fit English, Malay, Chinese and Tamil at 360, 390 and 1280 CSS px. [Editor](evidence/integrated-8825bb43/links360.png) | Pass for this suggestion |
| Directory recovery and identity | 21 distinct names. Clear search activated with Enter, cleared the query and returned focus to search. Lavaa opened under Ah Bakes. Back restored the Lavaa row. | Pass |
| Public destinations | At 360px, Contact seller opened example.com/contact, a documentation placeholder. Both public and private views had this same single link. Distinct approved social/custom links and a pending-only link remain unverified. Buyer description still ends in “cookiesa”. [Buyer](evidence/integrated-8825bb43/buyer360.png) | Engineering preparing representative before/after states |

The 360px signed-out buyer recheck on port 4318 showed “Homemade matcha cookies”, “RM28.00 per box of 10” and “Made to order”. The fixture typo is resolved. The only public link at this checkpoint was Contact seller to example.com/contact. The two BOH Tea references await a separate before/after review. [Corrected buyer listing](evidence/integrated-8825bb43/buyer-corrected-360.png)

### Early directory retest on port 4318

Verified the served entry b889e91123c88f59b99595b349919acc736715ff2e686ac9b3baacbf64496de2, login d8e2cebd58b425c79c0d8b6a722454b9402c0188792c2be1d5ce89a7087b04e1 and CSS 480961cbb254fe4035845fc8cf49439c89141aee5bb6ad269d723be1690dfc1c. Read-only directory test at http://127.0.0.1:4318/owner and signed-out buyer check at /. Browser viewport height 800 CSS px.

| Task | Rendered observation | Disposition |
| --- | --- | --- |
| Find and switch stores | Counted 21 distinct names. Searched and opened Lavaa Homemade Cookies and Amazin' Graze Malaysia. Enter placed focus on the source H2. Back restored the selected row and retained the search. Ah Bakes remained the authenticated identity. | Pass. [Phone directory](evidence/directory-b889e911/list-360.png) |
| Read source and price | Pending seller confirmation and observation date appeared below the source name. Four locales fit the list at widths 320, 360, 390 and 1280, and both sampled detail screens at 360 and 1280. At desktop width the first price sits roughly 600 CSS px from the Ladoo link. | Pass for facts and reflow. Design to review desktop scanning distance. [Desktop detail](evidence/directory-b889e911/detail-1280.png) |
| Recover from unmatched search | Entering xxxxxx gives “Stores found · 0” with only the native search cancel affordance. | Improvement requested: localized clear-search action and predictable focus. [Empty state](evidence/directory-b889e911/empty.png) |
| Leave the private workspace | Signed out and reopened the buyer storefront. Matcha Cookies remained visible; the inspected buyer page did not show the source directory or Lavaa. | Pass for rendered visibility. No catalogue writes. |
