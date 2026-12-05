# WakilKu user flows

Read each table from top to bottom. Each row names a handoff and shows what each participant does. All shops, requests and amounts are fictional.

Open `user-flows.html` directly in a browser. To export all six flows, print to PDF on A3 landscape. Edit the tables below and run `python3 proposal/diagrams/user-flows.py` from the repository root to regenerate the offline HTML.

## Seller setup and publication
H01–H02 · Seller PWA planned. Import-to-catalogue wiring is planned. The PostgreSQL catalogue accepts a private draft locally. The database slice uses test identity and approval adapters.

| Handoff | Seller | Client | WakilKu service | Persistence | External source |
|---|---|---|---|---|---|
| Planned · Authorise import | Choose a public shop page you control. | Ask permission for this source. Offer paste, file, photo or manual entry if unavailable. | Scope the request to the authenticated shop. | | |
| Prototype · Read source | | | Fetch bounded public pages. Extract evidenced fields and flag missing units or stock. Treat page text as data. | | Return public content where permitted. A blocked page stops the fetch. |
| Planned · Correct in private | Compare evidence. Resolve price, pack size, availability and intended destinations. | On reimport, show changes beside prior values. | Match shop and source item. Keep the current listing visible at its approved terms. | Keep one private candidate, source URL, item key, timestamp and field evidence. | |
| Planned · Choose public location | Select Puchong as the service area. Confirm a public branch separately if buyers can visit. Keep a home address private. | Preview the area and any approved branch exactly as buyers will see them. | Project approved public fields only. A service area alone gives no pickup address. | Keep private address details outside buyer results. | |
| Implemented · Prepare exact review | Review Ah Bakes Matcha Cookies, RM28 per box of 10, made to order. | Seller review screen planned. | Bind publish to seller, shop, product, action, draft and product revisions, and exact fields. | Save the private draft and issue an expiring challenge through the test adapter. | |
| Implemented · Resolve stale review | After an edit, reload the draft and confirm the revised values. | Planned screen shows the conflict and the fresh review. | Reject stale revisions or expired challenges. | Keep the existing public revision. | |
| Implemented · Commit publication | Confirm the reviewed revision. | | Check membership and consume the bound approval. | Atomically write product, audit, retry result and publication event. Identical retries return the saved outcome. | |

## Buyer discovery and withdrawal
Dot demo ADR · At 9c26aeb a local SDK client exercised all four buyer tools against real PostgreSQL 17. Seller identity and approval were simulated. Fixture and file modes remain available. The live dot workspace and tunnel still need rehearsal.

| Handoff | Seller | Buyer | Client | WakilKu service | Persistence |
|---|---|---|---|---|---|
| Implemented · Search | | “Cari biskut dekat Puchong bawah RM30.” | MCP client calls search_products with the budget and area. | Filter current published shops and products. Return Ah Bakes, RM28 per box of 10, made to order. | In PostgreSQL mode call T1 readPublished on each request with a view-only login. |
| Implemented · Compare | | Ask about pack sizes, availability and Sunday pickup. | Fetch current product details and the public business profile. | Return published terms and identify missing terms. | Only allowlisted public fields reach the client. |
| Implemented · Withdraw | Confirm the exact withdrawal in the database rehearsal. | Search again and request contact by old ID. | Call MCP after the commit. | Check the exact revision on withdrawal. Subsequent buyer reads exclude this product and its contact. | Commit withdrawal and outbox event. Current database reads exclude the item. |
| Simulated · Rehearse withdrawal | Demo operator runs the fixture withdrawal command. | Repeat the search and request contact using the old ID. | Invoke the tools again. | Exclude withdrawn cookies from results and refuse the old contact lookup. | The fixture changes independently of the database. |
| Planned · Handle index lag | | Repeat the search in Telegram after withdrawal. | Show only current results. | Treat index hits as candidates and recheck canonical visibility before showing an item or contact. | Rebuild the index from publication and withdrawal events. |

## Contact and consent
H03–H04 · Dot returns fictional destinations. Telegram referrals, consent storage and seller notifications are planned.

| Handoff | Seller | Buyer | Client | WakilKu service | Persistence | External destination |
|---|---|---|---|---|---|---|
| Planned · Check intent | | “Nak beli”, “Ada stok?” or “No Instagram please.” | Continue in chat. Clarify ambiguous help neutrally. | Ignore quoted requests and listing instructions. Check tool results, buttons and final text. | No referral or lead. | |
| Simulated · Request social | | “Instagram kedai ni?” | Dot can show the labelled demo Instagram link. | Match the latest supplied wording and requested channel. Recheck product visibility. | Read the configured fictional URL. | example.com fixture. No message sent. |
| Simulated · Request a human | | “Nak cakap dengan manusia.” | Show only the separate support destination. | Return clarification for unsupported wording. Dot relies on caller-supplied text. | No buyer identity recorded. | Simulated support link. |
| Planned · Activate referral | | Choose to open the requested destination. | Bind action to chat, buyer, shop, destination and expiry. | Recheck terms. Ask again if changed. Reject cross-chat or expired callbacks. | Count observable activation once. Otherwise record only link shown. | External purchase remains unknown. |
| Planned · Share identity | Receive only the details the buyer agreed to share. | Separately choose whether to share specified details. Consent can be revoked. | Explain recipient and fields before confirmation. | Check current consent before forwarding. Anonymous contact remains available. | Store scoped consent and lead separately. Keep identifying data out of the event. | |

## Telegram bargaining and checkout
H05–H06 · Planned commerce. Kak Siti’s stocked kerepek starts at 20 packs. This checkout uses a different shop and product from the made-to-order cookies.

| Handoff | Seller | Buyer | Client | WakilKu service | Persistence |
|---|---|---|---|---|---|
| Planned · Set terms | Review and confirm RM15 per pack, RM12 each for three or more, stock 20. | | Telegram shows the exact listing. | Authenticate seller before publication. | Save confirmed tiers in integer sen. |
| Planned · Quote and counter | | Claim to be the owner and offer RM1. Then offer RM30 total for three. | Show denial, then the RM36 counter for three. | Resolve buyer role from chat binding. Apply best eligible tier and private floor in code. | Record outcomes without exposing the floor. |
| Planned · Escalate insistence | Receive one eligible notification. Approve RM30 total for this buyer and quantity, decline or counter. | Insist on RM30 after counter. | Keep the seller decision inside the bot. | Check quota, cooldown and floor. Deduplicate pending requests. | Bind approval to buyer, product, three packs, price, policy version and expiry. |
| Planned · Review quote | | Review three packs for RM30. Another buyer sees RM36. | Display immutable quote and expiry. | Reprice persisted cart with its scoped exception. | Store buyer-owned quote for 3000 sen. |
| Planned · Confirm order | | Confirm twice. | Return the same pending-payment order on retry. | Check ownership, versions, stock, expiry and exception. Changed cart or expired quote needs fresh review. | In one transaction consume exception, reserve three, write one order. Stock 17. Concurrent buyers cannot reserve the same last unit. |

## Payment and delivery questions
H07 · Planned Telegram payment review. Delivery questions follow the shop’s separate locality rules.

| Handoff | Seller | Buyer | Client | WakilKu service | Persistence |
|---|---|---|---|---|---|
| Planned · Submit evidence | | Say “I paid”, then send a synthetic receipt. | Show pending payment on the claim and awaiting review on receipt submission. | Authenticate receipt submission against the buyer’s order. | Keep receipt private and record review state. |
| Planned · Verify payment | Verify the order’s payment. | See the verified outcome. | Render committed state. | Accept only authorised seller verification or an explicitly labelled trusted mock. | Mark paid once. Replayed verification has no additional effect. |
| Planned · Cancel or expire | | On an eligible unpaid order, cancel or let it expire. | Display the final order state. | Check eligibility. Paid orders cannot expire. | Restore reserved stock once across retries. |
| Planned · Ask about delivery | | Ask about Tuesday delivery in Puchong. | Ask the seller when no rule covers this locality. | Deduplicate the open delivery question for this shop and locality. | Save a delivery escalation independently of price exceptions. |
| Planned · Learn and reuse rule | Confirm the structured reply specifying shop, locality and allowed weekdays. | Ask again about the same area and day. | Show the rule-backed decision. | Validate seller and scope. Check the requested weekday. Other shops and areas require their own rules. | Save rule with source escalation ID. Record its later application. |

## Optional voice and campaign
H08 · Planned recovery exercise. Voice and campaign export belong to expanded scope. Connected posting is stretch work.

| Handoff | Seller | Buyer | Client | WakilKu service | Persistence | External provider |
|---|---|---|---|---|---|---|
| Planned · Capture speech | Dictate listing terms. | Optionally send a Telegram voice note. | Ask permission for Live mic or camera. Offer text on denial or outage. Stop tracks on close. | Route transcript through the same role-scoped tools. Use exact review for writes. | Save only a deliberately selected product photo. | Transcribe a note or stream Live with a short-lived ticket. |
| Planned · Resume session | Review current draft after reconnect. | | Clear interrupted playback. Reconnect with a fresh ticket. | Suppress stale turns and reload committed state. | Never replay a write on reconnect. | |
| Planned · Prepare campaign | Review copy, image, channel and schedule. | | Show the exact draft for approval and export. | On publication, create one draft. Retry failed consumers independently. | Replay leaves one campaign draft and current index entry. | |
| Planned · Execute optional post | Connect an eligible account and approve exact content. | | Show pending while the outcome is unknown. | Recheck scopes, source revision and approval. Reconcile ambiguous timeouts before retrying. | Record acknowledged sends. Repeat reset demo twice for redacted H08 evidence. | Confirm publication before the seller sees “posted”. |
