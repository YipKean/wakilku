# WakilKu design guide

A buyer should be able to read “RM28.00 per box of 10” at a glance. A seller reviewing a change should be able to tell which price buyers can see today. Give those facts the clearest space on the screen. Let the merchant’s name, product and own imagery give the shop its character.

## Theme and type

Use these shadcn semantic tokens in the shared library. The native HTML specimen and embedded buyer widget can map their local CSS variables to the same roles.

| Token | Value | Use |
| --- | --- | --- |
| background / foreground | #FAF7EF / #153F39 | Paper and ink. This pair has 10.89∶1 contrast. |
| card, popover / corresponding foreground | #FFFDF8 / #153F39 | Product surface, form and dialog |
| primary / primary-foreground | #153F39 / #FFFDF8 | Main action |
| secondary, accent / corresponding foreground | #FFE7B3 / #153F39 | Selected control or draft label |
| muted / muted-foreground | #EFEEE5 / #50645E | Supporting information. Muted text on paper has 5.90∶1 contrast. |
| border / input | #C6D0C6 / #73877B | Decorative divider / interactive boundary |
| destructive / destructive-foreground | #963C31 / #FFFDF8 | Error or destructive action with a text label |
| ring | #153F39 | Focus on light surfaces. Use the light primary foreground on dark panels. |
| brass | #C99554 | Botanical linework or decorative detail. Brass on paper measures only 2.48∶1. |

Set shop and editorial headings in Georgia, regular. Use system sans for the widget, controls, prices and body. Start at 32px for the shop name on mobile, 24px for a product heading, 16px for body and actions, 14px for secondary text. Use tabular numerals for prices. Align names, amounts and terms to the same leading edge. Use 12px card corners, 8px action corners and 16–24px card padding. Group by shop or transaction before adding another frame.

## Components by lane

| Owner and surface | Composition and behaviour |
| --- | --- |
| Shared UI · storefront library | Use CardHeader for identity, CardContent for terms and CardFooter for availability or an action. Use Button, Badge, ToggleGroup and titled Dialog from the existing shadcn base. A reference gallery belongs below the catalogue. The seller’s actual shop starts with their identity and main action. |
| Seller · publication review | Put product, price, sale unit, availability and visibility in one review block. For a change, label both amounts, e.g. “Published RM28.00” and “Proposed RM30.00”. Keep “Confirm and publish” beside the reviewed terms. While submitting, retain the values and show progress. Announce publication only after success for that revision. On a stale review, show the updated terms and request confirmation again. Label local simulations. |
| Seller · location | Place location after the shop introduction and main booking or shopping action. Use a simple list in merchant ink and paper. Each branch gets its own heading, seller-confirmed public address and optional visit note. Underline its verified directions link. For a verified map-only destination, show the branch name and “Open map”. For a service area, show a locality and “Service area”. Keep home addresses private unless explicitly approved for publication. Derive neither pins nor delivery promises from a locality. |
| Buyer · dot and catalogue | Show product name, shop and area, then price beside pack size and availability. Use the approved record and retain seller spelling. A text-only card works when imagery is missing. A supplied demo illustration needs a visible label. Withdrawal removes the product and its actions on the next read. Show the empty search result. Display a configured contact only on explicit request. |
| Pitch · slides and film | Use the packing interruption as the opening. Reserve the film’s vivid colours, Archivo Black and Barlow Condensed for that scene and its transition. Use paper, ink and a readable sans for evidence. Enlarge the actual buyer card until the last row is readable from the audience. Keep its pack, availability and illustration label intact. Label concept film, fictional catalogue and rehearsal captures. Keep sources and years beside figures. |
| Diagrams · architecture and journeys | Give each connector a verb and each step an actor. Label implementation status in words. Stack steps in reading order on mobile and repeat the actor at the step. |

## Local storefront

On the buyer page, give the merchant’s name and approved art the full header. The Ah Bakes botanical illustration belongs to the shop identity. Use initials when artwork is unavailable. Keep the language selector compact and place WakilKu’s credit in the footer.

Put service area below the header. Give each product one row with its description, confirmed price, pack and availability. Stack these on phones and align the terms in a second column on desktop. Place approved shop contact directly after the offers.

In the seller workspace, shrink the merchant header to leave room for the task. Keep sign-in prominent. Separate shop editing from the private source directory. A selected source shows its own name, observation date, status and first-party links. Keep the authenticated merchant’s name in the header while browsing. Returning to the directory should restore focus to the selected store.

Give the current private listing the first edit action. Place storefront suggestions below it, with one action that opens the relevant field. Keep pending contact destinations in seller review. Only confirmed social, map, booking and custom links belong on the public page.

## Language and access

Offer **Bahasa Melayu** and **English** in their own spelling. Set the document language to ms-MY or en-MY and preserve the selection through dialogs, errors and status changes. Use the original shop or product name when an approved translation is unavailable.

| Bahasa Melayu | English |
| --- | --- |
| Draf / Diterbitkan | Draft / Published |
| Sahkan dan terbitkan | Confirm and publish |
| Dibuat mengikut tempahan | Made to order |
| Alamat / Kawasan perkhidmatan | Address / Service area |
| Buka peta | Open map |
| RM28.00 sekotak (10 keping) | RM28.00 per box of 10 |

Format integer sen as MYR with the active locale. Read the unit and quantity from the listing. Six kuih squares at RM9.60 and a tray of 24 at RM34.80 need distinct labels. Use Asia/Kuala_Lumpur for confirmed schedules. A made-to-order listing can have unknown stock.

Test at 360px and at 200% zoom. Allow addresses, names, units and buttons to wrap. Keep targets at least 44px tall, give keyboard focus a visible 3px outline, and check Tab, Shift+Tab, Enter and Escape. Return focus to the opener after a dialog closes. Announce changed results or status once. Label icon-only actions, convey states with words, and respect reduced motion. Meet 4.5∶1 contrast for body text and 3∶1 for large text, focus indicators and essential control boundaries.

## Assets and provenance

- Use the approved logo on light paper and preserve its proportions and colours. Use the small icon at favicon sizes. Place the optional original botanical repeat in one narrow border on the shop panel. Keep wording, prices and product photography on a plain field. Describe the motif as batik-inspired. [Brand originals](../assets/brand/)
- Use seller-approved imagery for the matching item. Keep the five Malaysian brand photographs in the reference gallery. Preserve each photographer, linked source and licence, alt text and change note when reusing a photo. Record additional edits and apply the required share-alike terms to adaptations. A storefront or estate photo depicts a place. [Photo credits](../assets/catalogue-library/photos/credits.json)
- Keep research captures in the research context. Record permission, intended use, alt text and crop before promoting an asset. Follow the bundled font licences for the film and pitch. [Film type](../video/public/type/) · [Catalogue examples](../assets/catalogue-library/README.md)

Route new visual decisions and representative captures to the WakilKu design owner. Implementation stays with each surface owner. [Review and decisions](review.md)
