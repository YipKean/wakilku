# WakilKu pitch deck brief

The [current deck](presentation.html) has eleven slides. The Telegram screen recording follows the publication demo. The order film plays next, then the presenter delivers the closing line and opens Q&A.

## Extended six-minute rehearsal

Allow two further minutes for questions. One presenter speaks while a second person runs the film and demo. Give the product the longest slot. Use the [30-second Ah Bakes order film](media/wakilku-order-motion.mp4) as a self-contained insert. Advance to the film slide to start playback.

| Clock | Audience sees | Presenter and operator cues |
| --- | --- | --- |
| 0:00–0:25 | A parcel on the counter and a phone lighting up with “Kak, Jumaat boleh hantar ke Subang?” | “Kak Siti has an order to pack. She knows the answer, but she has to put the parcel down to type it. The next customer can ask the same thing in a different chat.” |
| 0:25–0:50 | **1.29 million MSMEs in Malaysia in 2025**, 96.2% of establishments. | “About a million of those firms are microenterprises. Many already use digital tools to sell. The work behind the counter is less connected.” Keep the national figures and source visible. |
| 0:50–0:57 | A shop page, customer messages and a packed order. | “Watch one pack price travel from the baker’s counter to the buyer’s assistant.” |
| 0:57–1:27 | Play the Ah Bakes order film full screen. | Give the film all 30 seconds. It shows seller setup, Telegram publication, a confirmed buyer order request and the matching seller report. |
| 1:27–1:55 | **Set up once.** Existing storefront → private draft → seller review → published shop. | Show the dated Lavaa source in the private directory. Switch to the signed-in fictional Ah Bakes shop and show its exact review. “A seller starts with existing shop facts and chooses what goes public.” |
| 1:55–2:23 | **Remember Saturday.** Seller confirms one rule, then two customers ask in different languages. Label this a staged delivery example. | Read the Malay rule and point to the same meaning on both customer answers below. “The language can change. The delivery day comes from the seller’s confirmation.” |
| 2:23–2:45 | **Three ways to shop.** Direct message, link in bio or the buyer’s own assistant. | Walk left to right through the three routes below. “The catalogue supplies the shop facts. When the buyer needs an answer the shop hasn’t published, they can explicitly ask the seller.” Point to the assistant route before opening dot. |
| 2:45–3:25 | Live customer search in dot. | Ask **“Find matcha cookies.”** Choose Ah Bakes Matcha Cookies and read **RM28 per box of ten, made to order**. The live path demonstrates search and selection. |
| 3:25–3:55 | Confirmed pickup enquiry → seller inbox receipt. | Use the rehearsed local receiver, confirm the buyer’s request and match the receipt on the seller dashboard. Say “The seller’s inbox received the pickup question.” The reply and pickup time in the concept walkthrough are illustrative. Use the receipt fallback if needed. |
| 3:55–4:15 | **Budget check.** 12 cookies on RM50 → 20 cookies for RM56 → RM6 over before delivery. | Show the [captured local Ah Bakes result](media/buyer-budget.jpg). “The shop sells whole boxes of ten. Two boxes cost fifty-six ringgit before delivery.” |
| 4:15–5:00 | **AI-native before and after.** Repeated answers across inboxes → a buyer asks in their own words and the assistant reads seller-approved facts. | “The buyer can check a real pack price and budget now. The seller decides what goes public and can see an explicit enquiry in the local inbox. In a pilot, we’d compare answer accuracy with the seller’s answers and count interruptions.” Time savings and adoption are still open. |
| 5:00–6:00 | Show the Codex-built offline catalogue sample. **RM28 approved. RM30 pending.** Run the verifier below. | “Suppose a new import says thirty ringgit. What should the buyer see? We used Codex to build a sample database and a check for exactly that. The approved price stays at twenty-eight until the seller reviews the change. That’s what we want a customer’s AI to get right.” |

## Saturday rule and shopping routes

In the staged Kak Siti example, the seller confirms **“Untuk Subang, hantar hari Sabtu saja.”** A Malay-speaking customer who asks **“Jumaat boleh hantar ke Subang?”** gets **“Untuk Subang, penghantaran hari Sabtu saja.”** A customer who asks **“Do you deliver to Subang on Friday?”** gets **“We deliver to Subang on Saturdays only.”** Keep locality, day and meaning identical. The live Ah Bakes pickup enquiry is a separate example and does not demonstrate learned delivery rules or a return reply.

```text
Direct message ────────┐
Link in bio ───────────┼──► Buyer question → Seller-approved shop facts → Answer
Buyer’s own assistant ─┘          └──► Explicit request → Seller inbox
```

The diagram shows the product direction. Direct messages are where the customer already asks. A bio link opens the shop. In the live assistant route, dot finds and rechecks the published Ah Bakes listing. The inbox arrow is a separate local rehearsal.

## Live operator run

Before doors open, rehearse on the presenting laptop with the published build. Start the [local storefront](../apps/local-storefront/README.md) with Node 24 and Docker Compose. Open `http://127.0.0.1:4317/owner`, select **Sign in with Google**, then choose **Ah Bakes Seller** in the Firebase emulator. Have the signed-out public shop and a fresh presentation dot conversation ready in separate tabs. Keep the local budget capture ready for 3:55.

1. **Sourced storefront · 1:27–1:55.** In **Store directory**, search for Lavaa and show the original page, date and one product with its source unit. The directory has 21 real storefront observations, 34 products and 76 sourced links. These are private evidence awaiting seller review. [Backend evidence](../packages/business/EVIDENCE.md)
2. **Signed-in seller assistant.** Return to the Ah Bakes workspace. Open **Improve storefront**, follow a suggestion to its editor and show the private draft and exact review. Open **View public shop** to show the already confirmed Matcha Cookies terms. If rehearsing a change, confirm only the reviewed revision on the isolated rehearsal catalogue. Keep the published RM28 fixture in place for the buyer run. [Seller walkthrough](../design/audits/walkthrough.md)
3. **Customer shop discovery · 2:45–3:25.** In the signed-in presentation dot, ask **“Find matcha cookies.”** Check for the actual WakilKu invocation, Ah Bakes picture and native product action. Choose the product and read **RM28 per box of ten, made to order**. If there’s time, open **Show shop links**. The reviewed BOH Tea links retain their attribution and **Contact seller** is a demo placeholder. [Dot rehearsal](../proposal/lanes/T3.md#rehearse-in-dot)
4. **Pickup enquiry · 3:25–3:55.** Use the live path if the local route passed rehearsal. Otherwise use the receipt fallback. Use the [one-machine receiver setup](../packages/marketing/HANDOFF.md#ah-bakes-on-one-machine), with the receiver and owner workspace sharing the same private SQLite file. In the connected local buyer view, choose Matcha Cookies and explicitly confirm a pickup enquiry. After a matching acknowledgement, switch to the signed-in seller dashboard, open **Buyer enquiries**, refresh, match the receipt reference and select **Mark handled**. Say “The seller’s inbox received the pickup question.” Acknowledgement means the inbox saved it. Checkout, payment verification and fulfilment are separate pending flows. The presentation dot has no verified shop receiver, so switch to the rehearsed local buyer tab for this step.

## Stage fallback

- If the seller workspace is unavailable, show the [captured source detail](../design/audits/evidence/directory-b889e911/detail-1280.png) and the [reviewed public storefront](../design/audits/evidence/final-24c19be0/after-buyer.png). Introduce them as local walkthrough captures.
- If the presentation dot or venue connection fails, return to the deck’s [published product capture](media/buyer-result.png). Click to enlarge it. **Show withdrawal** displays the [second local rehearsal capture](media/buyer-withdrawn.png) if asked about catalogue changes. Press **Esc** to return to the slide.
- If the request-to-inbox run fails or the laptop is on a checkout without the inbox, describe the verified loopback receipt and restart check from the [receiver evidence](../packages/marketing/HANDOFF.md#ah-bakes-on-one-machine). Report the stage delivery as unconfirmed unless its receipt matches. The optional shop-flow film illustrates the proposed reply.
- If the order film fails, show the [recorded receipt](../video/public/order-demo/receipt.json) and say “The seller sees the same order reference for one RM28 box.” Continue to **Set up once** and open the store directory.

## Evidence for the presenter

- Malaysia had 1,292,580 micro, small and medium enterprises in 2025, or 96.2% of all establishments. Within the MSME group, 1,000,876 were microenterprises (77.4%). These are national counts. The first proposed pilot is much narrower, with a home seller. [SME Corp Malaysia, citing DOSM](https://smecorp.gov.my/index.php/en/policies/2020-02-11-08-01-24/profile-and-importance-to-the-economy)
- Use the KRI/MDEC May 2026 paper for the finding about customer-facing digital tools and limited integration behind the scenes. Voice preference and the frequency of repeat questions need seller observation. [KRI/MDEC research](https://www.krinstitute.org/publications/from-survival-to-scale-digital-empowerment-for-malaysias-micro-and-small-enterprises)
- The 5 December dot rehearsal verified search, image and selection on `zhii_dot`. The T3 check passed 20 buyer tests and separately exercised PostgreSQL publication and replay. The team’s local storefront walkthrough verified the private directory, signed-in seller review and public projection. The seller inbox UI landed in `89fac454` on published `main`. The older local checkout at `f6df244` lacks it. Receiver persistence across restart has local test evidence. Rehearse the dashboard and receipt on the presenting laptop before calling that path live. The cross-machine receiver binding, checkout and verified payment remain pending. [Stage evidence and open handoffs](../proposal/KANBAN.md) · [T3 checks](../proposal/lanes/T3.md#repeat-the-checks)
- For the Codex close, open the T1 seller-import workstream and its `d5c6989` change. From the repo root, run `python3 primitives/link-import/sample-db/verify.py`. The verifier checks the approved RM28 box of ten, the pending RM30 revision, visibility after withdrawal and two fresh rebuilds. This is a separate SQLite sample. The stage buyer reads the portable approved Ah Bakes snapshot. Codex also ran the buyer checks, captured the before-and-after cards and produced the Remotion film. [Sample and queries](../primitives/link-import/sample-db/README.md) · [Verifier](../primitives/link-import/sample-db/verify.py) · [Film source](../video/src/OrderDemo.tsx)

## Judging cues

Use these cues within the existing slots.

| Criterion | What the judges can see |
| --- | --- |
| Problem & solution fit | Kak Siti stops packing to answer a question she already knows. Connect that scene to the seller workspace, where an owner can use existing shop facts, review them and publish the terms customers keep asking for. KRI/MDEC documents the integration gap. The frequency of interruptions still needs seller observation. |
| Build quality | Show the exact seller review, the approved listing in dot and the code-calculated budget result. If the local enquiry is ready, match the buyer acknowledgement to the inbox receipt. In the Codex close, show the verifier keeping the pending RM30 price private. |
| Novelty | A catalogue makes buyers browse by item. A shop chatbot keeps the conversation in its own channel. Here the buyer can ask in their own assistant and WakilKu supplies seller-approved facts, rechecks terms at selection and calculates a pack-aware budget. |
| Real-world value | A buyer who needs 12 cookies can immediately see that RM50 falls RM6 short before delivery. The seller can publish the exact terms and receive a confirmed enquiry in the local inbox. Answer accuracy, time saved and fewer interruptions are pilot measures. |
| Alignment with AI-Native Products & Operations | AI lets buyers express what they want in their own words. The catalogue supplies the facts, code applies pack sizes and prices, and the seller controls publication and handles requests that need a person. |
| Use of Codex | Show the repeatable SQLite fixture, the price-visibility verifier and its withdrawal and rebuild checks. Codex also ran buyer checks, captured evidence and produced the Remotion films. |

## Two-minute Q&A

- **“What works today?”** The seller can inspect sourced storefront facts, review private changes and publish approved terms. The customer can find and choose an approved product in dot. A configured local receiver can save an explicit product enquiry for the seller inbox.
- **“How far has the backend got?”** The team verified PostgreSQL catalogue reads and exact seller approvals, including private pricing, withdrawal and replay. Broader cross-channel acceptance and a verified remote shop receiver remain open. [Catalogue decision](../proposal/decisions/0008-catalogue-v1.md) · [Acceptance](../proposal/ACCEPTANCE.md)
- **“What happens if someone tries to override a rule?”** The separate input screen can hold or block a turn on a supplied score. We tested that routing with mock scores. We still need to measure how well a live model detects attacks and to verify the complete application decision log.
- **“Why would Kak Siti use this?”** Test that with one consenting seller and her real questions. Record answer accuracy, when she had to intervene, and whether she wants to keep using it.
- **“Can it take an order or payment?”** The local run can record a buyer enquiry for the shop. A committed order and verified payment still require the commerce flow and its acceptance checks.
- **“Why build this alongside the existing AI and commerce platforms?”** “The seller already has her shop, and the buyer has an assistant. We give that assistant access to the shop’s current product facts.”
- **“Where is the novelty?”** “The catalogue search uses a standard protocol. Our bet is local. A buyer can ask ‘Cari biskut dekat Puchong bawah RM30’ in their own assistant, and the shop still controls which price and pack size come back. We’ll find out how much that helps by counting repeat interruptions with a seller.”

## Optional post-pitch walkthrough

If a judge asks who handles a buyer’s question, play the [40-second shop-flow film](media/wakilku-shop-flow.mp4). Introduce it with “Here’s how a pickup question would get from the buyer’s chat to the shop owner and back.” The 30-second Ah Bakes order film plays in the main presentation.
