# Design review · 5 December 2026

The WakilKu design owner maintains the [guide](README.md) and reviews visual changes across lanes. Bring the actual mobile and desktop states, locale, fixture and implementation revision. The entries below distinguish source inspection, rendered proof and open checks.

| Surface | Evidence reviewed | Decision and follow-up |
| --- | --- | --- |
| Shared storefront and library | Native packages/ui HTML/CSS and active shadcn source. Reviewed 360px and 1440px storefront captures, including the revised mobile screen, from the component lane at d8b24d4. | Accept the serif shop name, single botanical band and plain listing cards. The lane applied “Kedai penjual”, replaced the pin with a service-area label, and shortened the mobile introduction. Price, pack, status and publication action fit together in the revised 360×900 capture. |
| Photography | Gallery component, five source/credit records and desktop gallery renders. Initial capture showed five blank frames. Refreshed capture shows all five images and captions after decoding. | Accept the separate reference gallery and uncropped photos. The lane reports successful loading with external requests blocked. Preserve credits during export. |
| Seller workflow | Read the standalone T2 review screen at d540309 and shared-checkout connector examples. The shadcn publication flow is a local simulation. | Apply shared tokens and both locales to the standalone review. Check focus return, retry and stale revision in the integrated flow. Source review only for that flow. |
| Branch and service-area cards | Reviewed seller lane’s Dudes Barber’s examples and source research. SS2 has an address and map destination. Kota Damansara has a map destination only. Reviewed the rendered Ah Bakes service-area label in the shared component. | Seller lane received branch placement and link wording. Final seller-generated branch, map-only and home/service-area renders await design review. Check long addresses at 360px and a private address omitted from the public output. |
| Buyer cards | Viewed buyer-result.png and buyer-withdrawn.png from the pitch checkout. Compared the actual published SQLite row with the buyer rehearsal record. | Accept RM28.00 per box of 10, made to order, the visible illustration label, and the cleared withdrawal result. Pending checks cover a signed-in presentation dot and the widget’s narrow viewport in that host. |
| Pitch | Sampled six frames of the 22-second film. Read presentation.html and the stage brief. Reviewed the six-slide rendered overview and both buyer-state images. | Accept film colours on the opening and film transition, then green on paper for evidence. The close distinguishes RM28 published from RM30 proposed. Projector legibility of the pack and availability line still needs a venue check. |
| Architecture and journey diagrams | Both lanes received the colour, typography, actor-label and mobile reading-order decisions. | Rendered diagram review pending. Check that reading the stacked mobile sequence preserves who acts and which operation follows. |

## Evidence boundaries

The catalogue contains 18 published fictional listings across four shops. The SQLite sample’s approved Matcha Cookies row is 2800 sen per box of ten. Its private 3000 sen proposal belongs only in seller review and the labelled pitch proof. The local buyer plugin passed six tests. The seed contract validator passed its schema and reference checks. Live provider, venue, assistive-technology and seller-language testing remain open.

[Catalogue](../assets/catalogue-library/catalogue.json) · [SQLite fixture](../primitives/link-import/sample-db/README.md) · [Buyer runbook](../packages/buyer-agent/README.md) · [Pitch brief](../pitch/deck-brief.md)
