# WakilKu pitch deck brief

Six minutes on stage, followed by two minutes for questions. One presenter speaks while a second person runs the film and demo. Give the product the longest slot. Use the [22-second concept film](media/wakilku-social-cut.mp4) as a self-contained insert. Start the film on click with local audio.

| Clock | Audience sees | Presenter and operator cues |
| --- | --- | --- |
| 0:00–0:35 | A parcel on the counter. One phone lights up. The screen reads “Kak, Jumaat boleh hantar ke Subang?” | “She’s got sambal on her hands, an order to pack, and a customer asking about Friday. She knows the answer. She still has to stop and type it.” Introduce Kak Siti as the seller in our concept. |
| 0:35–1:05 | One large figure, **1.29 million MSMEs in Malaysia in 2025**. The source and year stay visible. | “Many small businesses already use digital tools to talk to customers. KRI and MDEC found that fewer have connected those tools to the work behind the counter. We’re starting with one job. Can a customer get an accurate answer while the seller keeps packing?” |
| 1:05–1:27 | Play the concept film full screen. | Let the phone buzz, the reply and the return to packing carry the scene. Keep the 22 seconds clear of presenter narration. |
| 1:27–1:50 | Cut from “Sabtu je” to the presentation dot. Show **Buyer demo · fictional catalogue**. | “That was the seller experience we’re designing. Here’s a part you can try today. My AI can ask WakilKu what a shop actually sells. Let’s give it thirty ringgit and see what comes back.” |
| 1:50–4:05 | Buyer demo. Enlarge dot’s answer so pack size, price and availability fit on one screen. | Use the sequence below. Read the question aloud. Let a judge read the result. Use the second half of the slot to withdraw the product and ask again. |
| 4:05–5:00 | Return to the product card, with the seller’s price and pack size highlighted. Then show two pilot measures: **correct answers** and **seller interruptions**. | “A customer can ask in their own words and get the seller’s terms. The seller keeps selling where they already sell. For a pilot, we’d compare the answers with the seller’s own answers and count how often she still has to step in.” Mention that real-seller savings and adoption are still open questions. |
| 5:00–6:00 | **Built with Codex.** One short instruction, the related code and an observable result. | “The price on a web page can be useful. ‘In stock’ still doesn’t tell us how many jars are left.” Trace that distinction through the import change and check below. Show a matching Codex task or diff if its author can identify it. End with the buyer result or test output still visible. |

## Live buyer run

Before stage time, follow the [buyer runbook](../packages/buyer-agent/README.md) on Node 22 or later. From that package directory run `npm ci`, `npm test`, then `npm start`. Keep the server terminal open. Use the built-in fictional catalogue for this rehearsal. In a second terminal in the same directory run `node rehearsal.mjs reset`. Rehearse the presentation dot itself against the reachable endpoint and look for an actual tool invocation before using it on stage.

1. Ask **“Use WakilKu. Cari biskut dekat Puchong bawah RM30.”** Point to the `search_products` call and the Matcha Cookies result. Say “RM28 a box, ten cookies, made to order.”
2. Ask **“Instagram kedai ni?”** Show the explicitly simulated destination. A link is the complete result of this step.
3. Run `node rehearsal.mjs withdraw`. In a fresh conversation repeat the exact search. Check for a fresh tool call before narrating the empty result. Run `node rehearsal.mjs reset` after the demonstration.

If dot or the venue connection fails, switch to the local package terminal. Run `node --test --test-name-pattern="MCP client discovers" plugin.test.mjs` and show the HTTP client check for discovery, withdrawal and unavailable contact. Say “This is the local client checking the same endpoint behaviour.” If the projection laptop also fails, read the example result and identify it as the rehearsed result. If only the film fails, say “Kak Siti tells her assistant that Subang deliveries are Saturday only. The next customer gets the same answer while she packs.” Continue to the buyer demo.

## Evidence for the slide builder

- Put the MSME count in the slide footer with **Malaysia, 2025 · Ministry of Economy via RTM**. The denominator covers the whole MSME sector. Keep home sellers as the initial audience. [RTM report](https://berita.rtm.gov.my/niaga/senarai-berita-niaga/senarai-artikel/pemudah-teliti-langkah-perkukuh-pembiayaan-pmks/)
- Use the KRI/MDEC May 2026 paper for the finding about customer-facing digital tools and limited integration behind the scenes. Voice preference and the frequency of repeat questions need seller observation. [KRI/MDEC research](https://www.krinstitute.org/publications/from-survival-to-scale-digital-empowerment-for-malaysias-micro-and-small-enterprises)
- At product baseline `49b8e7e`, **six buyer-plugin tests passed locally** under Node 22. The suite exercises a real local HTTP endpoint against fictional data. The dot workspace rehearsal is a separate check. The film illustrates social inboxes, seller confirmation and rule reuse. Production catalogue integration, live social messaging, checkout and payment verification remain planned. [Dot decision](../proposal/decisions/0003-dot-demo.md) · [Acceptance criteria](../proposal/ACCEPTANCE.md)
- For the Codex slide, open `git show 783f5d8 -- primitives/link-import` and the test named “explicit price basis and availability survive as evidence.” Show what the parser keeps and what stays unknown. Keep an actual Codex session excerpt with the matching diff if claiming that specific implementation as Codex’s work. The commit records the team’s change. A directly demonstrated Codex contribution in this pitch bundle is authoring the Remotion composition, rendering the film and checking the exported frames. [Importer tests](../primitives/link-import/test/import.test.mjs) · [Film source](../video/src/PhoneFilm.tsx)

## Two-minute Q&A

- **“What works today?”** The local buyer tool searches published records, compares products, reads shop terms, and returns a requested simulated contact. Its next read reflects a withdrawn product.
- **“Why would Kak Siti use this?”** Test that with one consenting seller and her real questions. Record answer accuracy, when she had to intervene, and whether she wants to keep using it.
- **“Can it take an order or payment?”** The buyer demo ends at information or a simulated link. The proposed commerce flow requires a confirmed quote and separate payment verification.
- **“Why build this alongside the existing AI and commerce platforms?”** “The seller already has her shop, and the buyer has an assistant. We give that assistant access to the shop’s current product facts.”
